import { type DynamicModule, Global, Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { ThrottlerModule } from '@nestjs/throttler';
import type { Redis } from 'ioredis';
import { APP_CONFIG, type AppConfig } from './config/config.js';
import { AccessGuard } from './common/security/access.guard.js';
import {
  FnbThrottlerGuard,
  GLOBAL_IP_THROTTLER,
  RedisThrottlerStorage,
} from './common/throttle/throttle.js';
import { Database } from './infra/database/database.js';
import { REDIS, RedisLifecycle, createRedis } from './infra/redis/redis.js';
import { AppConfigController } from './modules/app-config/app-config.controller.js';
import { TenantConfigService } from './modules/app-config/tenant-config.service.js';
import { AuditController } from './modules/audit/audit.controller.js';
import { AuditService } from './modules/audit/audit.service.js';
import { AuthController } from './modules/auth/auth.controller.js';
import { AuthService } from './modules/auth/auth.service.js';
import { LoginLockout } from './modules/auth/lockout.service.js';
import { PasswordService } from './modules/auth/password.service.js';
import { PrincipalService } from './modules/auth/principal.service.js';
import { StepUpService } from './modules/auth/step-up.service.js';
import { TokenService } from './modules/auth/token.service.js';
import { CatalogController } from './modules/catalog/catalog.controller.js';
import { BranchMenuController, MenuController } from './modules/catalog/menu.controller.js';
import { MenuService } from './modules/catalog/menu.service.js';
import { BranchesService } from './modules/floor/branches.service.js';
import { BranchesController, FloorController } from './modules/floor/floor.controller.js';
import { FloorService } from './modules/floor/floor.service.js';
import { HealthController } from './modules/health/health.controller.js';
import { KitchenController } from './modules/kitchen/kitchen.controller.js';
import { KitchenService } from './modules/kitchen/kitchen.service.js';
import { OrdersController } from './modules/orders/orders.controller.js';
import { ApprovalService } from './modules/orders/approval.service.js';
import { OrdersService } from './modules/orders/orders.service.js';
import { TableOpsController } from './modules/orders/table-ops.controller.js';
import { TableOpsService } from './modules/orders/table-ops.service.js';
import { PaymentIntentsController } from './modules/payments/payment-intents.controller.js';
import { PaymentReviewController } from './modules/payments/payment-review.controller.js';
import { PaymentReviewService } from './modules/payments/payment-review.service.js';
import { PayoutAccountsController } from './modules/payments/payout-accounts.controller.js';
import { PayoutAccountsService } from './modules/payments/payout-accounts.service.js';
import { SettlementService } from './modules/payments/settlement.service.js';
import { WebhooksController } from './modules/payments/webhooks.controller.js';
import { MOMO_GATEWAY, MomoGateway } from './modules/payments/momo-gateway.js';
import { MomoMerchantsService } from './modules/payments/momo-merchants.service.js';
import { MomoPaymentsService } from './modules/payments/momo-payments.service.js';
import {
  MomoPaymentsController,
  MomoSettingsController,
  MomoWebhookController,
} from './modules/payments/momo.controller.js';
import { PrintRetention } from './modules/printing/print-retention.js';
import { PrintingController } from './modules/printing/printing.controller.js';
import { PublicQrController } from './modules/public-qr/public-qr.controller.js';
import { PublicQrService } from './modules/public-qr/public-qr.service.js';
import { QrProbeLimiter } from './modules/public-qr/qr-probe-limiter.js';
import { QrServiceRequestLimiter } from './modules/public-qr/qr-service-limiter.js';
import { RealtimeGateway } from './modules/realtime/realtime.gateway.js';
import { RealtimeService } from './modules/realtime/realtime.service.js';
import { RolesService } from './modules/staff/roles.service.js';
import { RolesController, StaffController } from './modules/staff/staff.controller.js';
import { StaffService } from './modules/staff/staff.service.js';
import { VoiceController } from './modules/voice/voice.controller.js';
import { DevicesController } from './modules/devices/devices.controller.js';
import { DevicesService } from './modules/devices/devices.service.js';
import { CashPaymentsController, ShiftsController } from './modules/shifts/shifts.controller.js';
import { ReportsController } from './modules/reports/reports.controller.js';
import { DashboardController } from './modules/reports/dashboard.controller.js';
import { InsightsController } from './modules/reports/insights.controller.js';
import { CashVouchersController } from './modules/shifts/cash-vouchers.controller.js';
import { CashbookController } from './modules/cashbook/cashbook.controller.js';
import { MessageDispatcher } from './modules/messaging/message-dispatcher.js';
import { messageProvider } from './modules/messaging/message-provider.js';
import { MessagingController } from './modules/messaging/messaging.controller.js';
import {
  BookingLinkController,
  PublicBookingController,
} from './modules/booking/booking.controller.js';
import { BookingService } from './modules/booking/booking.service.js';
import { CustomersController } from './modules/customers/customers.controller.js';
import { CustomersService } from './modules/customers/customers.service.js';
import { AppointmentsController } from './modules/appointments/appointments.controller.js';
import { AppointmentsService } from './modules/appointments/appointments.service.js';
import { TreatmentPackagesController } from './modules/treatment-packages/treatment-packages.controller.js';
import { MembershipsController } from './modules/memberships/memberships.controller.js';
import {
  PatientRecordsController,
  RecallsController,
} from './modules/patient-records/patient-records.controller.js';
import {
  ServicesController,
  PublicQuotesController,
  QuoteLinks,
} from './modules/services/services.controller.js';

/** Infrastructure shared by every feature module. */
@Global()
@Module({})
export class CoreModule {
  static forRoot(config: AppConfig): DynamicModule {
    return {
      module: CoreModule,
      providers: [
        { provide: APP_CONFIG, useValue: config },
        { provide: REDIS, useFactory: () => createRedis(config.REDIS_URL, 'fnb-api') },
        RedisLifecycle,
        Database,
        AuditService,
        RealtimeService,
        PasswordService,
        TokenService,
        PrincipalService,
      ],
      exports: [
        APP_CONFIG,
        REDIS,
        Database,
        AuditService,
        RealtimeService,
        PasswordService,
        TokenService,
        PrincipalService,
      ],
    };
  }
}

@Module({ controllers: [TreatmentPackagesController] })
class TreatmentPackagesModule {}
@Module({ controllers: [MembershipsController] })
class MembershipsModule {}
@Module({ controllers: [PatientRecordsController, RecallsController] })
class PatientRecordsModule {}
@Module({
  controllers: [ServicesController, PublicQuotesController],
  providers: [QuoteLinks, QrProbeLimiter],
})
class ServicesModule {}

@Module({ controllers: [HealthController] })
class HealthModule {}

@Module({
  controllers: [AuthController],
  providers: [AuthService, LoginLockout, StepUpService],
  exports: [LoginLockout, StepUpService],
})
class AuthModule {}

@Module({ controllers: [DevicesController], providers: [DevicesService] })
class DevicesModule {}

@Module({ controllers: [ShiftsController, CashPaymentsController, CashVouchersController] })
class ShiftsModule {}

@Module({ controllers: [ReportsController, DashboardController, InsightsController] })
class ReportsModule {}

@Module({ controllers: [AuditController] })
class AuditModule {}

@Module({ controllers: [CashbookController] })
class CashbookModule {}

/** Customer reminders: outbox API plus the background dispatcher. */
@Module({
  controllers: [MessagingController],
  providers: [messageProvider, MessageDispatcher],
  exports: [MessageDispatcher],
})
export class MessagingModule {}

/** Public booking page of a branch and the link managers share. */
@Module({
  controllers: [PublicBookingController, BookingLinkController],
  providers: [BookingService, QrProbeLimiter],
})
class BookingModule {}

@Module({
  imports: [AuthModule],
  controllers: [StaffController, RolesController],
  providers: [StaffService, RolesService],
})
class StaffModule {}

@Module({
  imports: [AuthModule],
  controllers: [AppConfigController],
  providers: [TenantConfigService],
})
class AppConfigModule {}

@Module({
  controllers: [CustomersController, AppointmentsController],
  providers: [CustomersService, AppointmentsService],
})
class SharedSchedulingModule {}

/** Branch menus, tables, and menu management. */
@Module({
  controllers: [CatalogController, MenuController, BranchMenuController],
  providers: [MenuService],
})
class CatalogModule {}

/** Branches, areas, tables and table QR codes. */
@Module({
  imports: [AuthModule],
  controllers: [BranchesController, FloorController],
  providers: [BranchesService, FloorService],
})
class FloorModule {}

/** Orders plus the table bill (approved voids/discounts, transfer, merge, split, tenders). */
@Module({
  imports: [AuthModule],
  controllers: [OrdersController, TableOpsController],
  providers: [OrdersService, TableOpsService, ApprovalService],
  exports: [OrdersService, TableOpsService],
})
class OrdersModule {}

@Module({
  imports: [AuthModule],
  controllers: [
    PaymentIntentsController,
    WebhooksController,
    PaymentReviewController,
    PayoutAccountsController,
    MomoPaymentsController,
    MomoSettingsController,
    MomoWebhookController,
  ],
  providers: [
    SettlementService,
    PaymentReviewService,
    PayoutAccountsService,
    MomoMerchantsService,
    MomoPaymentsService,
    { provide: MOMO_GATEWAY, useFactory: () => new MomoGateway() },
  ],
})
class PaymentsModule {}

@Module({
  imports: [OrdersModule],
  controllers: [PublicQrController],
  providers: [PublicQrService, QrProbeLimiter, QrServiceRequestLimiter],
})
class PublicQrModule {}

@Module({ providers: [RealtimeGateway] })
class RealtimeModule {}

/** Speech is recognised on the device; the API only turns text into a draft. */
@Module({ controllers: [VoiceController] })
class VoiceModule {}

@Module({ controllers: [KitchenController], providers: [KitchenService] })
class KitchenModule {}

/** Print hub: jobs filed by the API, claimed once by a hub device. */
@Module({
  imports: [OrdersModule],
  controllers: [PrintingController],
  providers: [PrintRetention],
  exports: [PrintRetention],
})
class PrintingModule {}

/** Feature modules mirror the product modules in @fnb/contracts MODULE_CATALOG. */
export const FEATURE_MODULES = [
  HealthModule,
  AuthModule,
  DevicesModule,
  ShiftsModule,
  ReportsModule,
  AuditModule,
  CashbookModule,
  MessagingModule,
  BookingModule,
  AppConfigModule,
  StaffModule,
  CatalogModule,
  FloorModule,
  OrdersModule,
  PaymentsModule,
  PublicQrModule,
  RealtimeModule,
  VoiceModule,
  KitchenModule,
  PrintingModule,
  SharedSchedulingModule,
  TreatmentPackagesModule,
  MembershipsModule,
  PatientRecordsModule,
  ServicesModule,
];

@Module({})
export class AppModule {
  static forRoot(config: AppConfig): DynamicModule {
    return {
      module: AppModule,
      imports: [
        CoreModule.forRoot(config),
        ThrottlerModule.forRootAsync({
          inject: [REDIS],
          useFactory: (redis: Redis) => ({
            throttlers: [{ name: 'default', ttl: 60_000, limit: 600 }, GLOBAL_IP_THROTTLER],
            storage: new RedisThrottlerStorage(redis),
          }),
        }),
        ...FEATURE_MODULES,
      ],
      // Order matters: throttle first (cheap), then authenticate/authorise.
      providers: [
        { provide: APP_GUARD, useClass: FnbThrottlerGuard },
        { provide: APP_GUARD, useClass: AccessGuard },
      ],
    };
  }
}
