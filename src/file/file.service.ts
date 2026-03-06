import {
  BadRequestException,
  Injectable,
  InternalServerErrorException,
} from '@nestjs/common';
import { createClient, SupabaseClient } from '@supabase/supabase-js';
import { randomUUID } from 'crypto';
import * as XLSX from 'xlsx';
import { FamilySide } from '../guest/guest.entity';
import { IGuest } from '../guest/guest.interface';

type GuestInsertRow = Omit<IGuest, 'id'> & { id: string };
type SheetRowValue = string | number | null;

@Injectable()
export class FileService {
  private readonly supabaseClient: SupabaseClient | null;

  constructor() {
    const supabaseUrl = process.env.SUPABASE_URL;
    const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

    this.supabaseClient =
      supabaseUrl && supabaseKey ? createClient(supabaseUrl, supabaseKey) : null;
  }

  async uploadGuestsFromExcel(tenantId: string, file: Express.Multer.File) {
    if (!this.supabaseClient) {
      throw new InternalServerErrorException('Supabase client is not configured');
    }

    if (!file?.buffer?.length) {
      throw new BadRequestException('An Excel file is required');
    }

    const guestsToInsert = this.extractGuests(file.buffer, tenantId);
    if (guestsToInsert.length === 0) {
      throw new BadRequestException('No guests found in the uploaded file');
    }

    const { count: existingGuestCount, error: existingGuestsError } = await this.supabaseClient
      .from('guests')
      .select('id', { count: 'exact', head: true })
      .eq('tenant_id', tenantId);

    if (existingGuestsError) {
      throw new InternalServerErrorException('Failed to check existing guests');
    }

    if ((existingGuestCount ?? 0) > 0) {
      throw new BadRequestException(
        'Guests already exist for this tenant. Clear them manually before uploading.',
      );
    }

    const { data, error: insertError } = await this.supabaseClient
      .from('guests')
      .insert(guestsToInsert)
      .select('*');

    if (insertError) {
      throw new InternalServerErrorException('Failed to import guests from file');
    }

    return {
      imported: data?.length ?? 0,
      primaryGuests: guestsToInsert.filter((guest) => guest.is_primary_guest).length,
      additionalPax: guestsToInsert.filter((guest) => !guest.is_primary_guest).length,
    };
  }

  private extractGuests(fileBuffer: Buffer, tenantId: string) {
    const workbook = XLSX.read(fileBuffer, { type: 'buffer' });
    const brideGuests = this.parseSheet(workbook, 'Bride', FamilySide.BRIDE, tenantId);
    const groomGuests = this.parseSheet(workbook, 'Groom', FamilySide.GROOM, tenantId);

    return [...brideGuests, ...groomGuests];
  }

  private parseSheet(
    workbook: XLSX.WorkBook,
    sheetName: string,
    familySide: FamilySide,
    tenantId: string,
  ) {
    const sheet = workbook.Sheets[sheetName];
    if (!sheet) {
      throw new BadRequestException(`Sheet "${sheetName}" is missing from the Excel file`);
    }

    const rows = XLSX.utils.sheet_to_json<Array<SheetRowValue>>(sheet, {
      header: 1,
      range: 2,
      defval: null,
      blankrows: false,
      raw: false,
    });

    const [headerRow, ...dataRows] = rows;
    if (!headerRow) {
      throw new BadRequestException(`Sheet "${sheetName}" is empty`);
    }

    const normalizedHeaders = headerRow.map((header) =>
      this.normalizeColumnName(header?.toString() ?? ''),
    );
    const headerIndex = this.buildHeaderIndex(normalizedHeaders, sheetName);

    const parsedGuests: GuestInsertRow[] = [];

    for (const row of dataRows) {
      const rawName = this.toTrimmedString(row[headerIndex.name]);

      if (!rawName) {
        continue;
      }

      const tableNumber = this.parsePositiveInteger(
        row[headerIndex.tableNumber],
        `${sheetName} guest "${rawName}" has an invalid table number`,
      );
      const parkingCoupon = this.parseNonNegativeInteger(
        row[headerIndex.parkingCoupon],
        `${sheetName} guest "${rawName}" has an invalid parking coupon value`,
      );
      const numberPresent = this.parseNonNegativeInteger(
        row[headerIndex.numberPresent],
        `${sheetName} guest "${rawName}" has an invalid number present value`,
      );

      const accompanyingNames = this.parseCompanionNames(row[headerIndex.accompanyingNames]);
      const guestNames = [rawName, ...accompanyingNames];

      const primaryGuestId = randomUUID();
      const comments = this.toTrimmedString(row[headerIndex.comments]);

      guestNames.forEach((name, index) => {
        const isPrimaryGuest = index === 0;

        parsedGuests.push({
          id: isPrimaryGuest ? primaryGuestId : randomUUID(),
          name,
          table_number: tableNumber,
          tenant_id: tenantId,
          additional_pax_of: isPrimaryGuest ? null : primaryGuestId,
          is_present: false,
          is_primary_guest: isPrimaryGuest,
          parking_coupon: isPrimaryGuest ? parkingCoupon : 0,
          family_side: familySide,
          comments,
        });
      });
    }

    return parsedGuests;
  }

  private buildHeaderIndex(normalizedHeaders: string[], sheetName: string) {
    const getRequiredHeaderIndex = (headerText: string, isStrictMatch = true) => {
      const index = isStrictMatch
        ? normalizedHeaders.indexOf(headerText)
        : normalizedHeaders.findIndex((header) => header.includes(headerText));

      if (index === -1) {
        throw new BadRequestException(
          isStrictMatch
            ? `Sheet "${sheetName}" is missing required column "${headerText}"`
            : `Sheet "${sheetName}" is missing required column containing "${headerText}"`,
        );
      }

      return index;
    };

    return {
      name: getRequiredHeaderIndex('name'),
      tableNumber: getRequiredHeaderIndex('table number'),
      accompanyingNames: getRequiredHeaderIndex('accompanying names', false),
      parkingCoupon: getRequiredHeaderIndex('parking coupon'),
      numberPresent: getRequiredHeaderIndex('number present'),
      comments: getRequiredHeaderIndex('comments'),
    };
  }

  private normalizeColumnName(columnName: string) {
    return columnName.toLowerCase().trim();
  }

  private parseCompanionNames(value: string | number | null | undefined) {
    const text = this.toTrimmedString(value);
    if (!text) {
      return [];
    }

    return text
      .split(/[\n,]/)
      .map((name) => name.trim())
      .filter((name) => Boolean(name));
  }

  private toTrimmedString(value: string | number | null | undefined) {
    if (value === null || value === undefined) {
      return null;
    }

    const normalized = value.toString().trim();
    return normalized.length > 0 ? normalized : null;
  }

  private parsePositiveInteger(
    value: string | number | null | undefined,
    errorMessage: string,
  ) {
    const parsed = this.parseInteger(value, errorMessage);
    if (parsed < 1) {
      throw new BadRequestException(errorMessage);
    }
    return parsed;
  }

  private parseNonNegativeInteger(
    value: string | number | null | undefined,
    errorMessage: string,
  ) {
    const parsed = this.parseInteger(value, errorMessage);
    if (parsed < 0) {
      throw new BadRequestException(errorMessage);
    }
    return parsed;
  }

  private parseInteger(value: string | number | null | undefined, errorMessage: string) {
    if (value === null || value === undefined || value === '') {
      return 0;
    }

    const parsed =
      typeof value === 'number'
        ? value
        : Number.parseInt(value.toString().trim(), 10);

    if (!Number.isInteger(parsed)) {
      throw new BadRequestException(errorMessage);
    }

    return parsed;
  }
}
