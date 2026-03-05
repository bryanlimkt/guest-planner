import {
  Column,
  Entity,
  JoinColumn,
  ManyToOne,
  OneToMany,
  PrimaryGeneratedColumn,
} from 'typeorm';
import { TenantEntity } from '../tenant/tenant.entity';

export enum FamilySide {
  BRIDE = 'BRIDE',
  GROOM = 'GROOM',
}

@Entity('guests')
export class GuestEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'text' })
  name: string;

  @Column({ type: 'int', name: 'table_number' })
  tableNumber: number;

  @Column({ type: 'uuid', name: 'tenant_id' })
  tenantId: string;

  @ManyToOne(() => TenantEntity, { nullable: false })
  @JoinColumn({ name: 'tenant_id' })
  tenant: TenantEntity;

  @Column({ type: 'uuid', name: 'additional_pax_of', nullable: true })
  additionalPaxOf: string | null;

  @ManyToOne(() => GuestEntity, (guest) => guest.additionalPax, { nullable: true })
  @JoinColumn({ name: 'additional_pax_of' })
  additionalPaxOfGuest: GuestEntity | null;

  @OneToMany(() => GuestEntity, (guest) => guest.additionalPaxOfGuest)
  additionalPax: GuestEntity[];

  @Column({ type: 'boolean', name: 'is_present', default: false })
  isPresent: boolean;

  @Column({ type: 'boolean', name: 'is_primary_guest', default: false })
  isPrimaryGuest: boolean;

  @Column({ type: 'int', name: 'parking_coupon', default: 0 })
  parkingCoupon: number;

  @Column({ type: 'enum', enum: FamilySide, name: 'family_side' })
  familySide: FamilySide;

  @Column({ type: 'text', nullable: true })
  comments: string | null;
}
