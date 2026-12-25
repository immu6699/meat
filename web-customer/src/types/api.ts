export interface UserSummary {
  id: number;
  full_name: string;
  phone: string | null;
  email: string | null;
  role: string;
  is_active: boolean;
  is_phone_verified: boolean;
  is_email_verified: boolean;
  last_login_at: string | null;
}

export interface TokenResponse {
  access_token: string;
  refresh_token: string;
  token_type: string;
  expires_in: number;
  user: UserSummary;
}

export interface Address {
  id: number;
  label: string;
  recipient_name: string;
  phone: string;
  line1: string;
  line2?: string | null;
  landmark?: string | null;
  city: string;
  state: string;
  pincode: string;
  latitude?: number | null;
  longitude?: number | null;
  is_default: boolean;
}

export interface NotificationItem {
  id: number;
  order_id: number | null;
  channel: string;
  title: string;
  message: string;
  is_read: boolean;
  created_at: string;
}

export interface FestivalCampaign {
  id: number;
  festival_id: number;
  title: string;
  subtitle: string | null;
  promo_code: string | null;
  discount_type: string;
  discount_value: number;
  max_discount_amount: number | null;
  min_order_amount: number;
  starts_at: string;
  ends_at: string;
}

export interface Festival {
  id: number;
  name: string;
  slug: string;
  occasion_type: string;
  description: string | null;
  banner_image_url: string | null;
  event_date: string;
  booking_start_date: string;
  booking_end_date: string;
  cutoff_datetime: string;
  max_orders: number;
  booked_orders: number;
  deposit_required_pct: number | null;
  is_featured: boolean;
  is_active: boolean;
  campaigns: FestivalCampaign[];
  remaining_orders: number;
  is_booking_open: boolean;
}

export interface Category {
  id: number;
  name: string;
  slug: string;
  description: string | null;
  image_url: string | null;
  requires_legal_permit: boolean;
  permitted_regions: string[];
  display_order: number;
}

export interface PrepOption {
  id: number;
  name: string;
  code: string;
  description: string | null;
  charge_type: 'FLAT' | 'PER_KG' | 'TIERED';
  charge_amount: number;
  tier_threshold_kg: number;
  allows_custom_instructions: boolean;
  prep_time_minutes: number;
  is_default: boolean;
}

export interface Product {
  id: number;
  category_id: number;
  category_name: string;
  category_slug: string;
  name: string;
  slug: string;
  sku: string;
  short_description: string | null;
  description: string | null;
  origin_label: string | null;
  price_per_kg: number;
  min_qty_kg: number;
  max_qty_kg: number;
  step_qty_kg: number;
  tax_rate_pct: number;
  extra_charge_per_order: number;
  is_festival_special: boolean;
  is_available: boolean;
  requires_legal_permit: boolean;
  permitted_regions: string[];
  available_qty_kg: number;
  is_low_stock: boolean;
  primary_image_url: string | null;
  preparation_options: PrepOption[];
}

export interface PickupLocation {
  id: number;
  name: string;
  code: string;
  address_line: string;
  city: string;
  state: string;
  pincode: string;
  phone: string;
  opening_hours: string;
  pickup_instructions: string | null;
}

export interface DeliveryZone {
  id: number;
  name: string;
  code: string;
  city: string;
  state: string;
  pincodes: string[];
  base_fee: number;
  free_delivery_above: number | null;
  min_order_amount: number;
  estimated_delivery_text: string;
  max_distance_km: number;
}

export interface BookingSlot {
  id: number;
  festival_id: number | null;
  slot_date: string;
  start_time: string;
  end_time: string;
  label: string;
  fulfillment_mode: string;
  max_orders: number;
  booked_orders: number;
  remaining_orders: number;
  remaining_capacity_kg: number;
  is_available: boolean;
}

export interface PublicSettings {
  currency_code: string;
  currency_symbol: string;
  store_name: string;
  service_charge_label: string;
  default_service_charge: number;
  tax_inclusive: boolean;
  cod_enabled: boolean;
  cop_enabled: boolean;
  online_payment_enabled: boolean;
  default_deposit_pct: number;
  email_login_enabled: boolean;
  support_phone: string;
  support_email: string;
}

export interface CartItem {
  key: string;
  product: Product;
  quantity_kg: number;
  prep: PrepOption | null;
  custom_instructions: string;
}

export interface PriceLineOut {
  product_id: number;
  product_name: string;
  category_name: string;
  quantity_kg: number;
  unit_price_per_kg: number;
  meat_amount: number;
  preparation_option_id: number | null;
  preparation_name: string;
  charge_type: string;
  charge_unit_amount: number;
  preparation_charge: number;
  extra_charge: number;
  tax_rate_pct: number;
  tax_amount: number;
  line_total: number;
  custom_instructions: string | null;
}

export interface PriceCalcResponse {
  currency_code: string;
  currency_symbol: string;
  lines: PriceLineOut[];
  total_weight_kg: number;
  meat_subtotal: number;
  preparation_total: number;
  service_charge: number;
  delivery_charge: number;
  discount_amount: number;
  tax_amount: number;
  grand_total: number;
  deposit_required: number;
  tax_inclusive: boolean;
  delivery_zone_id: number | null;
  delivery_zone_name: string | null;
  pickup_location_id: number | null;
  pickup_location_name: string | null;
  estimated_delivery_text: string | null;
  applied_promo_code: string | null;
}

export interface PaymentRecord {
  id: number;
  provider: string;
  provider_order_id: string | null;
  provider_payment_id: string | null;
  amount: number;
  currency: string;
  payment_kind: string;
  status: string;
  signature_verified: boolean;
  created_at: string;
}

export interface OrderRecord {
  id: number;
  order_number: string;
  festival_id: number | null;
  festival_name: string | null;
  slot_label: string | null;
  slot_date: string | null;
  fulfillment_type: 'STORE_PICKUP' | 'HOME_DELIVERY';
  pickup_location_name: string | null;
  delivery_zone_name: string | null;
  address_snapshot: Record<string, string | null> | null;
  promo_code: string | null;
  status: string;
  payment_method: string;
  payment_status: string;
  total_weight_kg: number;
  meat_subtotal: number;
  preparation_total: number;
  service_charge: number;
  delivery_charge: number;
  discount_amount: number;
  tax_amount: number;
  grand_total: number;
  deposit_required: number;
  amount_paid: number;
  customer_notes: string | null;
  cancellation_reason: string | null;
  created_at: string;
  items: {
    id: number;
    product_id: number;
    product_name: string;
    category_name: string;
    unit_price_per_kg: number;
    quantity_kg: number;
    meat_amount: number;
    preparation_charge: number;
    tax_amount: number;
    line_total: number;
    preparation_detail: {
      preparation_name: string;
      custom_instructions: string | null;
      prep_status: string;
    } | null;
  }[];
  status_history: {
    id: number;
    from_status: string | null;
    to_status: string;
    changed_by_role: string | null;
    note: string | null;
    created_at: string;
  }[];
  payments: PaymentRecord[];
}
