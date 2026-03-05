export interface IGuest {
  id: string;
  name: string;
  table_number: number;
  tenant_id: string;
  additional_pax_of: string | null;
  is_present: boolean;
  is_primary_guest: boolean;
  parking_coupon: number;
  family_side: 'BRIDE' | 'GROOM';
  comments: string | null;
}
