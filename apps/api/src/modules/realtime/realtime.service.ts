import { Injectable } from '@nestjs/common';
import type { Server } from 'socket.io';

/** Server → client events. Clients can never trigger these (no relay). */
export type RealtimeEvent =
  | 'config.changed'
  | 'access.changed'
  | 'session.revoked'
  | 'order.created'
  | 'order.updated'
  | 'kitchen.ticket'
  | 'kitchen.item_updated'
  | 'print.job'
  | 'payment.succeeded'
  | 'payment.review_required'
  | 'payment.review_resolved'
  | 'payout_account.changed'
  | 'qr.order_requested'
  | 'qr.service_requested'
  | 'floor.changed'
  | 'appointment.changed'
  | 'menu.changed';

/** Room names are derived from verified claims only — never from client input. */
export const rooms = {
  tenant: (tenantId: string) => `t:${tenantId}`,
  user: (tenantId: string, userId: string) => `t:${tenantId}:u:${userId}`,
  session: (tenantId: string, sessionId: string) => `t:${tenantId}:s:${sessionId}`,
  branchStaff: (tenantId: string, branchId: string) => `t:${tenantId}:b:${branchId}:staff`,
  branchKitchen: (tenantId: string, branchId: string) => `t:${tenantId}:b:${branchId}:kds`,
  branchPrintHub: (tenantId: string, branchId: string) => `t:${tenantId}:b:${branchId}:hub`,
  branchAppointments: (tenantId: string, branchId: string) =>
    `t:${tenantId}:b:${branchId}:appointments`,
  paymentsReview: (tenantId: string) => `t:${tenantId}:payments-review`,
  payoutOwners: (tenantId: string) => `t:${tenantId}:payout-owners`,
};

@Injectable()
export class RealtimeService {
  private server: Server | undefined;

  attach(server: Server): void {
    this.server = server;
  }

  emit(
    room: string | readonly string[],
    event: RealtimeEvent,
    payload: Record<string, unknown>,
  ): void {
    this.server?.to(room as string | string[]).emit(event, payload);
  }

  /** Whether a socket is in the room right now (e.g. a print hub of the branch is online). */
  async hasMembers(room: string): Promise<boolean> {
    if (!this.server) return false;
    try {
      return (await this.server.in(room).fetchSockets()).length > 0;
    } catch {
      return false;
    }
  }

  /**
   * Roles, permissions or branches of these users changed. Rooms are chosen
   * at connect time, so their sockets are closed; clients reload their
   * configuration and reconnect into the rooms they are now entitled to.
   */
  refreshUsers(tenantId: string, userIds: Iterable<string>): void {
    const userRooms = [...new Set(userIds)].map((id) => rooms.user(tenantId, id));
    if (userRooms.length === 0) return;
    this.server?.to(userRooms).emit('access.changed', {});
    this.server?.in(userRooms).disconnectSockets(true);
  }

  /** Kicks every socket of a user (account disabled, password reset by a manager). */
  disconnectUser(tenantId: string, userId: string): void {
    const room = rooms.user(tenantId, userId);
    this.server?.to(room).emit('session.revoked', {});
    this.server?.in(room).disconnectSockets(true);
  }

  /**
   * A branch was deactivated: nobody may keep receiving its orders, tickets
   * or print jobs. Its rooms are emptied; clients reload their configuration
   * and reconnect into the branches they can still access.
   */
  closeBranch(tenantId: string, branchId: string): void {
    const branchRooms = [
      rooms.branchStaff(tenantId, branchId),
      rooms.branchKitchen(tenantId, branchId),
      rooms.branchPrintHub(tenantId, branchId),
      rooms.branchAppointments(tenantId, branchId),
    ];
    this.server?.to(branchRooms).emit('access.changed', {});
    this.server?.in(branchRooms).disconnectSockets(true);
  }

  /** Kicks every socket of a session (logout, revocation, refresh-token reuse). */
  disconnectSession(tenantId: string, sessionId: string): void {
    const room = rooms.session(tenantId, sessionId);
    this.server?.to(room).emit('session.revoked', {});
    this.server?.in(room).disconnectSockets(true);
  }
}
