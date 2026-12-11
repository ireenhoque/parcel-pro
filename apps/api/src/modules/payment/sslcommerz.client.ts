import env from "../../config/env.js";

const SANDBOX_INIT_URL = "https://sandbox.sslcommerz.com/gwprocess/v4/api.php";
const SANDBOX_VALIDATION_URL =
  "https://sandbox.sslcommerz.com/validator/api/validationserverAPI.php";

export interface SslCommerzInitRequest {
  transactionId: string;
  amount: number;
  currency: string;
  successUrl: string;
  failUrl: string;
  cancelUrl: string;
  ipnUrl: string;
  customerName: string;
  customerEmail: string;
  customerAddress: string;
  customerCity: string;
  customerPhone: string;
  productName: string;
  productCategory: string;
  parcelId: string;
  trackingId: string;
}

export interface SslCommerzInitResult {
  gatewayUrl: string;
  sessionKey: string | null;
}

export interface SslCommerzValidationResponse {
  status?: string;
  tran_id?: string;
  val_id?: string;
  amount?: string | number;
  currency_type?: string;
  currency?: string;
  store_id?: string;
  bank_tran_id?: string;
  card_type?: string;
  card_issuer?: string;
  tran_date?: string;
  validated_on?: string;
  APIConnect?: string;
  error?: string;
}

export interface SslCommerzGateway {
  initiateSession(input: SslCommerzInitRequest): Promise<SslCommerzInitResult>;
  validateTransaction(valId: string): Promise<SslCommerzValidationResponse>;
}

function getSandboxCredentials(): { storeId: string; storePassword: string } {
  if (!env.SSLCOMMERZ_IS_SANDBOX) {
    throw new Error("Only SSLCommerz sandbox mode is permitted in this phase");
  }
  if (!env.SSLCOMMERZ_STORE_ID || !env.SSLCOMMERZ_STORE_PASSWORD) {
    throw new Error("SSLCommerz sandbox credentials are not configured");
  }
  return {
    storeId: env.SSLCOMMERZ_STORE_ID,
    storePassword: env.SSLCOMMERZ_STORE_PASSWORD,
  };
}

export const defaultSslCommerzGateway: SslCommerzGateway = {
  async initiateSession(input: SslCommerzInitRequest): Promise<SslCommerzInitResult> {
    const { storeId, storePassword } = getSandboxCredentials();

    const params = new URLSearchParams({
      store_id: storeId,
      store_passwd: storePassword,
      total_amount: String(input.amount),
      currency: input.currency,
      tran_id: input.transactionId,
      success_url: input.successUrl,
      fail_url: input.failUrl,
      cancel_url: input.cancelUrl,
      ipn_url: input.ipnUrl,
      shipping_method: "NO",
      product_name: input.productName,
      product_category: input.productCategory,
      product_profile: "general",
      cus_name: input.customerName,
      cus_email: input.customerEmail,
      cus_add1: input.customerAddress,
      cus_city: input.customerCity,
      cus_postcode: "1000",
      cus_country: "Bangladesh",
      cus_phone: input.customerPhone,
      value_a: input.parcelId,
      value_b: input.trackingId,
    });

    const response = await fetch(SANDBOX_INIT_URL, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: params.toString(),
    });

    const data = (await response.json().catch(() => null)) as {
      status?: string;
      failedreason?: string;
      GatewayPageURL?: string;
      sessionkey?: string;
    } | null;

    if (
      !response.ok ||
      !data ||
      data.status !== "SUCCESS" ||
      typeof data.GatewayPageURL !== "string" ||
      !data.GatewayPageURL.startsWith("https://")
    ) {
      throw new Error(data?.failedreason || "SSLCommerz session initiation failed");
    }

    return {
      gatewayUrl: data.GatewayPageURL,
      sessionKey: data.sessionkey ?? null,
    };
  },

  async validateTransaction(valId: string): Promise<SslCommerzValidationResponse> {
    const { storeId, storePassword } = getSandboxCredentials();

    const url = new URL(SANDBOX_VALIDATION_URL);
    url.searchParams.set("val_id", valId);
    url.searchParams.set("store_id", storeId);
    url.searchParams.set("store_passwd", storePassword);
    url.searchParams.set("v", "1");
    url.searchParams.set("format", "json");

    const response = await fetch(url.toString(), { method: "GET" });
    const data = (await response.json().catch(() => null)) as SslCommerzValidationResponse | null;

    if (!response.ok || !data) {
      throw new Error("SSLCommerz validation API request failed");
    }

    return data;
  },
};
