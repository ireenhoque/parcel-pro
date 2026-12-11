export interface IBranch {
  branchCode: string;
  name: string;
  address: string;
  district: string;
  area: string;
  phone: string;
  isActive?: boolean;
  createdAt?: Date;
  updatedAt?: Date;
}
