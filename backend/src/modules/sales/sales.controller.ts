import { Body, Controller, Delete, Get, Header, HttpCode, Param, ParseUUIDPipe, Patch, Post, Query, StreamableFile, UploadedFile, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { AuthUser } from '../access/auth-user';
import { CurrentUser, RequirePermission } from '../access/decorators';
import {
  ChangeScheduleDto, CreatePlanDto, CreateReservationDto, CreateSaleDto, EndDealDto, HandOverDto, InstallmentQueryDto, MilestoneReachedDto, PaymentQueryDto, PaymentReasonDto, PreviewDto, RecordPaymentDto, ReservationQueryDto,
  ResubmitPaymentDto, SaleQueryDto, UpdatePlanDto, UpdateReservationDto, UpdateSaleDto,
} from './dto/sales.dto';
import { PaymentPlansService } from './payment-plans.service';
import { MAX_RECEIPT_BYTES, PaymentsService, UploadedReceipt } from './payments.service';
import { ReservationsService } from './reservations.service';
import { SalesService } from './sales.service';

const Id = () => Param('id', ParseUUIDPipe);
// Kept in memory until it has been checked, then written to private storage.
const ReceiptUpload = () => UseInterceptors(FileInterceptor('receipt', { limits: { fileSize: MAX_RECEIPT_BYTES, files: 1, fields: 20, fieldSize: 10_000 } }));

@Controller('payment-plans')
export class PaymentPlansController {
  constructor(private readonly service: PaymentPlansService) {}

  @Get()
  @RequirePermission('sales.read')
  list(@CurrentUser() user: AuthUser) {
    return this.service.list(user);
  }

  @Post()
  @RequirePermission('payment_plans.manage')
  create(@CurrentUser() user: AuthUser, @Body() dto: CreatePlanDto) {
    return this.service.create(user, dto);
  }

  @Post('preview')
  @HttpCode(200)
  @RequirePermission('sales.read')
  preview(@Body() dto: PreviewDto) {
    return this.service.preview(dto);
  }

  @Patch(':id')
  @RequirePermission('payment_plans.manage')
  update(@CurrentUser() user: AuthUser, @Id() id: string, @Body() dto: UpdatePlanDto) {
    return this.service.update(user, id, dto);
  }

  @Delete(':id')
  @HttpCode(204)
  @RequirePermission('payment_plans.manage')
  remove(@CurrentUser() user: AuthUser, @Id() id: string) {
    return this.service.remove(user, id);
  }
}

@Controller('reservations')
export class ReservationsController {
  constructor(private readonly service: ReservationsService) {}

  @Get()
  @RequirePermission('sales.read')
  list(@CurrentUser() user: AuthUser, @Query() query: ReservationQueryDto) {
    return this.service.list(user, query);
  }

  @Get(':id')
  @RequirePermission('sales.read')
  view(@CurrentUser() user: AuthUser, @Id() id: string) {
    return this.service.view(user, id);
  }

  @Post()
  @RequirePermission('leads.update', 'sales.read')
  create(@CurrentUser() user: AuthUser, @Body() dto: CreateReservationDto) {
    return this.service.create(user, dto);
  }

  @Patch(':id')
  @RequirePermission('sales.update')
  update(@CurrentUser() user: AuthUser, @Id() id: string, @Body() dto: UpdateReservationDto) {
    return this.service.update(user, id, dto);
  }

  @Post(':id/cancel')
  @HttpCode(200)
  @RequirePermission('leads.update', 'sales.read')
  cancel(@CurrentUser() user: AuthUser, @Id() id: string, @Body() dto: EndDealDto) {
    return this.service.cancel(user, id, dto);
  }
}

@Controller()
export class SalesController {
  constructor(private readonly service: SalesService) {}

  @Get('sales')
  @RequirePermission('sales.read')
  list(@CurrentUser() user: AuthUser, @Query() query: SaleQueryDto) {
    return this.service.list(user, query);
  }

  @Get('sales/summary')
  @RequirePermission('sales.read')
  summary(@CurrentUser() user: AuthUser, @Query() query: SaleQueryDto) {
    return this.service.summary(user, query);
  }

  @Get('sales/:id')
  @RequirePermission('sales.read')
  view(@CurrentUser() user: AuthUser, @Id() id: string) {
    return this.service.view(user, id);
  }

  @Post('sales')
  @RequirePermission('sales.create', 'leads.update')
  create(@CurrentUser() user: AuthUser, @Body() dto: CreateSaleDto) {
    return this.service.create(user, dto);
  }

  @Patch('sales/:id')
  @RequirePermission('sales.update')
  update(@CurrentUser() user: AuthUser, @Id() id: string, @Body() dto: UpdateSaleDto) {
    return this.service.update(user, id, dto);
  }

  @Patch('sales/:id/schedule')
  @RequirePermission('sales.change_terms')
  schedule(@CurrentUser() user: AuthUser, @Id() id: string, @Body() dto: ChangeScheduleDto) {
    return this.service.changeSchedule(user, id, dto);
  }

  @Post('sales/:id/hand-over')
  @HttpCode(200)
  @RequirePermission('sales.update')
  handOver(@CurrentUser() user: AuthUser, @Id() id: string, @Body() dto: HandOverDto) {
    return this.service.handOver(user, id, dto);
  }

  @Post('sales/:id/cancel')
  @HttpCode(200)
  @RequirePermission('sales.cancel')
  cancel(@CurrentUser() user: AuthUser, @Id() id: string, @Body() dto: EndDealDto) {
    return this.service.cancel(user, id, dto);
  }

  @Get('installments')
  @RequirePermission('sales.read')
  due(@CurrentUser() user: AuthUser, @Query() query: InstallmentQueryDto) {
    return this.service.due(user, query);
  }

  @Get('milestones')
  @RequirePermission('payment_plans.manage')
  milestones(@CurrentUser() user: AuthUser) {
    return this.service.waitingMilestones(user);
  }

  @Post('milestones/reached')
  @HttpCode(200)
  @RequirePermission('payment_plans.manage')
  reached(@CurrentUser() user: AuthUser, @Body() dto: MilestoneReachedDto) {
    return this.service.milestoneReached(user, dto);
  }
}

@Controller('payments')
export class PaymentsController {
  constructor(private readonly service: PaymentsService) {}

  @Get()
  @RequirePermission('payments.read')
  list(@CurrentUser() user: AuthUser, @Query() query: PaymentQueryDto) {
    return this.service.list(user, query);
  }

  @Get('summary')
  @RequirePermission('payments.read')
  summary(@CurrentUser() user: AuthUser) {
    return this.service.summary(user);
  }

  @Get(':id')
  @RequirePermission('payments.read')
  view(@CurrentUser() user: AuthUser, @Id() id: string) {
    return this.service.view(user, id);
  }

  @Post()
  @RequirePermission('payments.record', 'payments.read')
  @ReceiptUpload()
  record(@CurrentUser() user: AuthUser, @Body() dto: RecordPaymentDto, @UploadedFile() file?: UploadedReceipt) {
    return this.service.record(user, dto, file);
  }

  @Post(':id/resubmit')
  @HttpCode(200)
  @RequirePermission('payments.record', 'payments.read')
  @ReceiptUpload()
  resubmit(@CurrentUser() user: AuthUser, @Id() id: string, @Body() dto: ResubmitPaymentDto, @UploadedFile() file?: UploadedReceipt) {
    return this.service.resubmit(user, id, dto, file);
  }

  @Post(':id/confirm')
  @HttpCode(200)
  @RequirePermission('payments.confirm', 'payments.read')
  confirm(@CurrentUser() user: AuthUser, @Id() id: string) {
    return this.service.confirm(user, id);
  }

  @Post(':id/reject')
  @HttpCode(200)
  @RequirePermission('payments.confirm', 'payments.read')
  reject(@CurrentUser() user: AuthUser, @Id() id: string, @Body() dto: PaymentReasonDto) {
    return this.service.reject(user, id, dto.reason);
  }

  @Post(':id/reverse')
  @HttpCode(200)
  @RequirePermission('payments.confirm', 'payments.read')
  reverse(@CurrentUser() user: AuthUser, @Id() id: string, @Body() dto: PaymentReasonDto) {
    return this.service.reverse(user, id, dto.reason);
  }

  // Private: never cached by a browser or proxy, and never run as a page.
  @Get(':id/receipts/:receiptId')
  @Header('Cache-Control', 'private, no-store')
  @Header('X-Content-Type-Options', 'nosniff')
  @Header('Content-Security-Policy', "default-src 'none'; sandbox")
  @RequirePermission('payments.read')
  async receipt(@CurrentUser() user: AuthUser, @Id() id: string, @Param('receiptId', ParseUUIDPipe) receiptId: string) {
    const { receipt, content } = await this.service.receipt(user, id, receiptId);
    return new StreamableFile(content, { type: receipt.mimeType, length: content.length, disposition: `inline; filename*=UTF-8''${encodeURIComponent(receipt.fileName)}` });
  }
}
