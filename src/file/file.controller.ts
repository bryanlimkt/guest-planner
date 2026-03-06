import {
  BadRequestException,
  Controller,
  Post,
  Req,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { Request } from 'express';
import { FileService } from './file.service';

type AuthenticatedRequest = Request & {
  user: {
    tenantId: string;
  };
};

@Controller('file')
export class FileController {
  constructor(private readonly fileService: FileService) {}

  @Post('guests/upload')
  @UseInterceptors(FileInterceptor('file'))
  uploadGuests(
    @Req() req: AuthenticatedRequest,
    @UploadedFile() file?: Express.Multer.File,
  ) {
    if (!file) {
      throw new BadRequestException('file is required');
    }

    return this.fileService.uploadGuestsFromExcel(req.user.tenantId, file);
  }
}
