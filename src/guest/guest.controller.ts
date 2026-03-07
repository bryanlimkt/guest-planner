import { Body, Controller, Delete, Get, Param, Put, Query, Req } from '@nestjs/common';
import { Request } from 'express';
import { FamilySide } from './guest.entity';
import { GuestService } from './guest.service';

type AuthenticatedRequest = Request & {
  user: {
    tenantId: string;
  };
};

type UpdateGuestBody = {
  tableNumber?: number | string;
  isPresent?: boolean;
};

@Controller('guests')
export class GuestController {
  constructor(private readonly guestService: GuestService) {}

  @Get('stats')
  getGuestStats(@Req() req: AuthenticatedRequest) {
    return this.guestService.getGuestStats(req.user.tenantId);
  }

  @Get()
  getGuests(
    @Req() req: AuthenticatedRequest,
    @Query('name') name?: string,
    @Query('guestName') guestName?: string,
    @Query('additionalPaxOfGuestUuid') additionalPaxOfGuestUuid?: string,
    @Query('tableNumber') tableNumber?: string,
    @Query('familySide') familySide?: FamilySide | string,
    @Query('isPresent') isPresent?: string,
  ) {
    return this.guestService.getGuests(req.user.tenantId, {
      name: name ?? guestName,
      additionalPaxOfGuestUuid,
      tableNumber,
      familySide,
      isPresent,
    });
  }

  @Put(':guestId')
  updateGuest(
    @Req() req: AuthenticatedRequest,
    @Param('guestId') guestId: string,
    @Body() body: UpdateGuestBody,
  ) {
    return this.guestService.updateGuest(req.user.tenantId, guestId, {
      tableNumber: body.tableNumber,
      isPresent: body.isPresent,
    });
  }

  @Delete()
  deleteGuests(@Req() req: AuthenticatedRequest) {
    return this.guestService.deleteGuests(req.user.tenantId);
  }
}
