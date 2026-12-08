import { Logger } from '@nestjs/common';
import { type OnGatewayConnection, type OnGatewayInit, WebSocketGateway } from '@nestjs/websockets';
import { surfaceSchema, type Surface } from '@fnb/contracts';
import type { Server, Socket } from 'socket.io';
import { z } from 'zod';
import { assertDeviceSurface, type Principal } from '../../common/security/principal.js';
import { PrincipalService } from '../auth/principal.service.js';
import { RealtimeService, rooms } from './realtime.service.js';

const handshakeSchema = z.object({
  token: z.string().min(20).max(4096),
  surface: surfaceSchema,
  /** This POS prints for the branch (opt-in per device, see the printers screen). */
  printHub: z.boolean().optional(),
});

interface SocketData {
  principal: Principal;
  surface: Surface;
  printHub: boolean;
}

/** Max client→server packets per minute before the socket is dropped. */
const CLIENT_PACKET_BUDGET = 60;

/**
 * Push-only gateway. There are no client message handlers: clients cannot
 * join rooms, broadcast, or forge server events (print jobs, payments…).
 */
@WebSocketGateway()
export class RealtimeGateway implements OnGatewayInit<Server>, OnGatewayConnection<Socket> {
  private readonly logger = new Logger(RealtimeGateway.name);

  constructor(
    private readonly principals: PrincipalService,
    private readonly realtime: RealtimeService,
  ) {}

  afterInit(server: Server): void {
    this.realtime.attach(server);
    server.use((socket, next) => {
      const parsed = handshakeSchema.safeParse(socket.handshake.auth);
      if (!parsed.success) return next(new Error('unauthorized'));
      this.principals
        .authenticateToken(parsed.data.token)
        .then((principal) => {
          assertDeviceSurface(principal, parsed.data.surface);
          (socket.data as SocketData) = {
            principal,
            surface: parsed.data.surface,
            printHub: parsed.data.printHub === true,
          };
          next();
        })
        .catch(() => next(new Error('unauthorized')));
    });
  }

  async handleConnection(socket: Socket): Promise<void> {
    const { principal, surface, printHub } = socket.data as SocketData;
    const t = principal.tenantId;
    // Receipts carry payment details: only cashiers' POS devices print them.
    const hub =
      printHub &&
      surface === 'pos' &&
      principal.enabledModules.has('printing') &&
      principal.permissions.has('payment.collect');
    const joined = [
      rooms.tenant(t),
      rooms.user(t, principal.userId),
      rooms.session(t, principal.sessionId),
    ];
    for (const branchId of principal.branchIds) {
      joined.push(rooms.branchStaff(t, branchId));
      if (surface === 'kds' && principal.permissions.has('kitchen.view'))
        joined.push(rooms.branchKitchen(t, branchId));
      if (hub) joined.push(rooms.branchPrintHub(t, branchId));
      if (principal.permissions.has('appointment.view'))
        joined.push(rooms.branchAppointments(t, branchId));
    }
    if (principal.permissions.has('payment.confirm_manual_transfer'))
      joined.push(rooms.paymentsReview(t));
    if (principal.permissions.has('payout_account.manage')) joined.push(rooms.payoutOwners(t));
    await socket.join(joined);

    // Re-authentication is forced when the access token expires.
    const ttl = Math.max(0, principal.accessTokenExpiresAt - Date.now());
    const expiry = setTimeout(() => socket.disconnect(true), Math.min(ttl, 2_147_000_000));
    let packets = 0;
    const window = setInterval(() => (packets = 0), 60_000);
    socket.onAny(() => {
      packets += 1;
      if (packets > CLIENT_PACKET_BUDGET) {
        this.logger.warn(
          { tenantId: t, userId: principal.userId },
          'socket exceeded client packet budget',
        );
        socket.disconnect(true);
      }
    });
    socket.once('disconnect', () => {
      clearTimeout(expiry);
      clearInterval(window);
    });
  }
}
