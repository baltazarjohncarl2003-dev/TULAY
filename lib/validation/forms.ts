import { z } from "zod";
import { toCentavos } from "@/lib/format";

// Limits from the original app's form maxlengths. Become admin settings with the backend.
export const MAX_QUANTITY = 10_000_000;

const text = (max: number) => z.string().trim().min(1, "Required").max(max);
const optionalText = (max: number) => z.string().trim().max(max).optional().default("");
const int = (min: number, max = MAX_QUANTITY) => z.coerce.number().int("Whole number").min(min).max(max);
const optionalInt = (min: number, max = MAX_QUANTITY) =>
  z.preprocess((v) => (v === "" || v == null ? null : v), z.coerce.number().int().min(min).max(max).nullable());
/** Peso text field -> integer centavos (null when blank). */
const money = z
  .string()
  .default("")
  .transform((v, ctx) => {
    try {
      return toCentavos(v);
    } catch (e) {
      ctx.addIssue({ code: "custom", message: (e as Error).message });
      return z.NEVER;
    }
  });
const requiredMoney = money.refine((v) => v !== null && v > 0, "Required");
const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Pick a date");
const httpsUrl = z.union([z.literal(""), z.string().trim().url().startsWith("https://", "Must start with https://")]);
const checkbox = z.preprocess((v) => v === "on" || v === true, z.boolean());
export const unitSchema = z.enum(["pcs", "boxes", "packs", "sets", "kg"]);
export const deliveryTermsSchema = z.enum(["supplier_delivery", "buyer_pickup", "third_party_freight"]);
export const birInvoiceSchema = z.enum(["vat", "non_vat", "none"]);
export const MAX_PRICE_TIERS = 5;

/** A repeated form field: absent -> [], one value -> [value], many -> as is. */
const list = z.preprocess((v) => (v == null ? [] : Array.isArray(v) ? v : [v]), z.array(z.string()));

const email = z.string().trim().email("Enter a valid email");
// Supabase enforces the 8-char minimum and letters+digits too; it has no maximum, so 50 lives only here.
const password = z
  .string()
  .min(8, "At least 8 characters")
  .max(50, "At most 50 characters")
  .regex(/[A-Za-z]/, "Include at least one letter")
  .regex(/\d/, "Include at least one number");
const matching = <T extends { password: string; confirmPassword: string }>(v: T) => v.password === v.confirmPassword;
const mismatch = { message: "Passwords do not match", path: ["confirmPassword"] };

export const signInSchema = z.object({ email, password: z.string().min(1, "Enter your password").max(50) });
export const signUpSchema = z
  .object({
    email,
    name: text(100),
    password,
    confirmPassword: z.string(),
    role: z.enum(["buyer", "supplier"]),
    acceptTerms: z.preprocess((v) => v === "on" || v === true, z.boolean()).refine((v) => v, "Accept the Terms and Privacy Policy to continue"),
  })
  .refine(matching, mismatch);
export const forgotPasswordSchema = z.object({ email });
export const newPasswordSchema = z.object({ password, confirmPassword: z.string() }).refine(matching, mismatch);

export const loginCodeSchema = z.object({ code: z.string().regex(/^\d{6}$/, "Enter the 6-digit code") });
export const mfaVerifySchema = loginCodeSchema.extend({ factorId: z.string().uuid() });

// ---- Stage 1 backend inputs (shared by forms and Server Actions)

export const SUPPLIER_DOCUMENT_KINDS = {
  dti_sec: "DTI or SEC registration",
  bir: "BIR certificate (Form 2303)",
  mayors_permit: "Mayor's or business permit",
  valid_id: "Owner's valid ID",
  other: "Other supporting document",
} as const;
export const supplierDocumentSchema = z.object({
  kind: z.enum(Object.keys(SUPPLIER_DOCUMENT_KINDS) as [keyof typeof SUPPLIER_DOCUMENT_KINDS, ...(keyof typeof SUPPLIER_DOCUMENT_KINDS)[]]),
  storagePath: z.string().regex(/^[0-9a-f-]{36}\/[A-Za-z0-9._-]{1,200}$/, "Invalid file path"),
  fileName: text(200),
});
export const SUPPLIER_DOCUMENT_MAX_BYTES = 10 * 1024 * 1024;
export const SUPPLIER_DOCUMENT_TYPES = ["application/pdf", "image/jpeg", "image/png"] as const;

/** Statuses an admin can move a supplier to; the database decides which moves are allowed. */
export const supplierStatusSchema = z.object({
  supplierId: z.string().uuid(),
  status: z.enum(["under_review", "verified", "rejected", "suspended", "restricted"]),
  reason: optionalText(500),
});

export const settingSchema = z.object({
  key: z.string().regex(/^[a-z0-9_]+$/),
  value: z.string().trim().max(200),
});

/** Percent text ("1.5") -> integer basis points (150), no floats. */
const percentToBps = z
  .string()
  .trim()
  .regex(/^\d{1,3}(\.\d{1,2})?$/, "Use a percent like 1.5")
  .transform((v) => {
    const [whole, frac = ""] = v.split(".");
    return Number(whole) * 100 + Number(frac.padEnd(2, "0"));
  })
  .refine((bps) => bps <= 10_000, "100% at most");
export const commissionScheduleSchema = z.object({
  ratePercent: percentToBps,
  startsOn: isoDate,
  categorySlug: z.string().default(""),
  note: optionalText(300),
});

export const accountSchema = z.object({
  name: text(100),
  phone: z.union([z.literal(""), z.string().regex(/^09\d{9}$/, "Use 09XXXXXXXXX")]),
  businessName: optionalText(150),
  industry: optionalText(150),
  city: optionalText(150),
  province: optionalText(150),
  website: httpsUrl,
  about: optionalText(900),
});

export const accountSectionSchemas = {
  all: accountSchema,
  personal: accountSchema.pick({ name: true, phone: true }),
  business: accountSchema.omit({ name: true, phone: true }),
};

/** Generated once per form (crypto.randomUUID on the server page) so a double submit creates one record. */
const idempotencyKey = z.string().uuid().optional();

export const rfqSchema = z.object({
  idempotencyKey,
  product: text(160),
  categorySlug: text(60),
  description: text(2500),
  specs: text(1800),
  quantity: int(1),
  unit: unitSchema,
  city: text(100),
  province: text(100),
  requiredBy: isoDate,
  budget: money,
  deliveryPreference: z.union([deliveryTermsSchema, z.literal("any")]),
  needsBirInvoice: checkbox,
  sharingConsent: checkbox.refine((v) => v, "Consent is required to submit"),
  publicBoard: checkbox,
});
/** Files a buyer may attach to a request: MIME type -> file extension. Keep in step with the `rfq-files` bucket. */
export const RFQ_FILE_TYPES = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "application/pdf": "pdf",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document": "docx",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet": "xlsx",
} as const;
export const RFQ_FILE_MAX_BYTES = 10 * 1024 * 1024;
export const RFQ_FILE_MAX_COUNT = 10;
/**
 * Staged uploads to link to a request: `<uuid>.<ext>` at the root of the `rfq-files` bucket, in display order.
 * No user folder: it would show the buyer's id in a public file's URL. The database checks who uploaded each file.
 */
export const rfqAttachmentsSchema = z
  .array(
    z.object({
      path: z.string().regex(/^[0-9a-f-]{36}\.(jpg|png|webp|pdf|docx|xlsx)$/),
      fileName: z.string().trim().min(1).max(200),
    }),
  )
  .max(RFQ_FILE_MAX_COUNT);

/** Blank form field -> undefined, so drafts can leave it empty. */
const blankable = <S extends z.ZodType>(s: S) => z.preprocess((v) => (v === "" ? undefined : v), s.optional());

/** Drafts only need a product name; every other field may be blank or incomplete (checked on submit). */
export const rfqDraftSchema = z.object({
  idempotencyKey,
  product: text(160),
  categorySlug: blankable(z.string().trim().max(60)),
  description: optionalText(2500),
  specs: optionalText(1800),
  quantity: optionalInt(1),
  unit: unitSchema.default("pcs"),
  city: optionalText(100),
  province: optionalText(100),
  requiredBy: blankable(isoDate),
  budget: money,
  deliveryPreference: z.union([deliveryTermsSchema, z.literal("any")]).default("any"),
  needsBirInvoice: checkbox,
  sharingConsent: checkbox,
  publicBoard: checkbox,
});

/** Parallel tier rows -> sorted tiers, each starting above `aboveQty`. Blank rows are dropped. */
function parseTiers(minList: string[], priceList: string[], aboveQty: number, ctx: z.RefinementCtx) {
  const priceTiers: { minQty: number; unitPriceCentavos: number }[] = [];
  const rows = Math.max(minList.length, priceList.length);
  for (let i = 0; i < rows; i++) {
    const minRaw = (minList[i] ?? "").trim();
    const priceRaw = (priceList[i] ?? "").trim();
    if (minRaw === "" && priceRaw === "") continue;
    const minQty = int(aboveQty + 1).safeParse(minRaw);
    if (!minQty.success) {
      ctx.addIssue({ code: "custom", path: ["tierMinQty"], message: `Row ${i + 1}: minimum quantity must be a whole number above ${aboveQty}` });
      continue;
    }
    const price = requiredMoney.safeParse(priceRaw);
    if (!price.success || price.data === null) {
      ctx.addIssue({ code: "custom", path: ["tierUnitPrice"], message: `Row ${i + 1}: enter a unit price` });
      continue;
    }
    priceTiers.push({ minQty: minQty.data, unitPriceCentavos: price.data });
  }
  if (priceTiers.length > MAX_PRICE_TIERS) {
    ctx.addIssue({ code: "custom", path: ["tierMinQty"], message: `At most ${MAX_PRICE_TIERS} price tiers` });
  }
  priceTiers.sort((a, b) => a.minQty - b.minQty);
  if (new Set(priceTiers.map((t) => t.minQty)).size !== priceTiers.length) {
    ctx.addIssue({ code: "custom", path: ["tierMinQty"], message: "Each tier needs a different minimum quantity" });
  }
  return priceTiers;
}

export const quoteSchema = z.object({
  idempotencyKey,
  quantity: int(1),
  unitPrice: requiredMoney,
  setupFee: money,
  shippingFee: money,
  tax: money,
  leadDays: int(1, 365),
  validUntil: isoDate,
  paymentTerms: text(300),
  downpaymentPercent: int(1, 100),
  notes: optionalText(1200),
  deliveryTerms: deliveryTermsSchema,
  birInvoice: birInvoiceSchema,
  // Parallel repeated fields, one pair per tier row; blank rows are dropped.
  tierMinQty: list,
  tierUnitPrice: list,
})
  .transform((q, ctx) => {
    const priceTiers = parseTiers(q.tierMinQty, q.tierUnitPrice, q.quantity, ctx);
    return {
      idempotencyKey: q.idempotencyKey,
      quantity: q.quantity, unitPrice: q.unitPrice, setupFee: q.setupFee, shippingFee: q.shippingFee, tax: q.tax,
      leadDays: q.leadDays, validUntil: q.validUntil, paymentTerms: q.paymentTerms, downpaymentPercent: q.downpaymentPercent, notes: q.notes,
      deliveryTerms: q.deliveryTerms, birInvoice: q.birInvoice, priceTiers,
    };
  });

export const counterOfferSchema = z.object({
  idempotencyKey,
  quantity: int(1),
  unitPrice: requiredMoney,
  leadDays: int(1, 365),
  paymentTerms: text(300),
  message: optionalText(1000),
});

export const selectSupplierSchema = z.object({
  acceptedOfferId: z.string().default(""),
  ack: checkbox.refine((v) => v, "Please confirm"),
});

export const messageSchema = z.object({ body: text(2000) });

/** Percent text ("50", "33.5", up to 2 decimals) -> integer basis points (5000 = 50%). Same digits rule as pesos. */
const percentBps = z
  .string()
  .default("")
  .transform((v, ctx) => {
    let bps: number | null;
    try {
      bps = toCentavos(v); // "50.25" -> 5025: percent x 100 is exactly centavos-style parsing
    } catch {
      ctx.addIssue({ code: "custom", message: "Enter a percentage with at most 2 decimals" });
      return z.NEVER;
    }
    if (bps === null) {
      ctx.addIssue({ code: "custom", message: "Required" });
      return z.NEVER;
    }
    if (bps > 10000) {
      ctx.addIssue({ code: "custom", message: "The downpayment is from 0% to 100%" });
      return z.NEVER;
    }
    return bps;
  });

/**
 * An offer or counteroffer in a chat. Money -> integer centavos, downpaymentPercent -> basis points. The server
 * works out the subtotal, total and downpayment amount and checks the downpayment rule.
 */
export const chatOfferSchema = z.object({
  productName: text(160),
  productType: optionalText(80),
  specs: optionalText(1000),
  unit: unitSchema,
  quantity: int(1),
  unitPrice: requiredMoney,
  shippingFee: money.transform((v) => v ?? 0),
  leadDays: int(1, 365),
  downpaymentPercent: percentBps,
  paymentTerms: optionalText(300),
  conditions: optionalText(1000),
});

/**
 * A private RFQ to one supplier, sent as a card in their chat. productName is required only when the
 * RFQ is not about a listing (the server takes the listing's title otherwise). targetPrice is centavos or null.
 */
export const directRfqSchema = z.object({
  productName: optionalText(160),
  productType: optionalText(80),
  quantity: int(1),
  unit: unitSchema,
  targetPrice: money,
  specs: optionalText(1000),
  city: text(100),
  province: text(100),
  requiredBy: z.preprocess((v) => (v === "" ? undefined : v), isoDate.optional()),
  notes: optionalText(1000),
});

/**
 * Create or edit a listing. `idempotencyKey` is generated once per new-product form (crypto.randomUUID()),
 * so a double submit creates one draft. Images upload separately to the product-media bucket.
 */
export const productSchema = z
  .object({
    idempotencyKey: z.string().uuid().optional(),
    title: text(140),
    categorySlug: text(60),
    description: text(1500),
    moq: int(1),
    unit: unitSchema,
    indicativePrice: money,
    leadDays: optionalInt(1, 365),
    returnClass: z.enum(["standard", "custom", "final_sale"]),
    listingType: z.enum(["product", "service"]).default("product"),
    tierMinQty: list,
    tierUnitPrice: list,
  })
  .transform((p, ctx) => {
    const priceTiers = parseTiers(p.tierMinQty, p.tierUnitPrice, p.moq, ctx);
    return {
      idempotencyKey: p.idempotencyKey, title: p.title, categorySlug: p.categorySlug, description: p.description,
      moq: p.moq, unit: p.unit, indicativePrice: p.indicativePrice, leadDays: p.leadDays,
      returnClass: p.returnClass, listingType: p.listingType, priceTiers,
    };
  });

/** Admin decision on a pending listing; the database requires a reason to reject. */
export const productReviewSchema = z.object({
  productId: z.string().uuid(),
  status: z.enum(["approved", "rejected"]),
  reason: optionalText(500),
});

/** A file the browser already uploaded to product-media/<supplierId>/<productId>/<file>. */
export const productMediaSchema = z.object({
  productId: z.string().uuid(),
  storagePath: z.string().regex(/^[0-9a-f-]{36}\/[0-9a-f-]{36}\/[A-Za-z0-9._-]{1,200}$/, "Invalid file path"),
});
export const PRODUCT_MEDIA_MAX_BYTES = 5 * 1024 * 1024;
export const PRODUCT_MEDIA_TYPES = ["image/jpeg", "image/png", "image/webp"] as const;

export const supplierProfileSchema = z.object({
  businessName: text(150),
  legalName: text(150),
  categorySlug: text(60),
  city: text(100),
  province: text(100),
  moq: int(1),
  leadDays: int(1, 365),
  description: text(1600),
});

export const storefrontProfileSchema = supplierProfileSchema.omit({ legalName: true }).extend({
  businessType: z.enum(["manufacturer", "supplier", "wholesaler", "distributor", "service_provider"]),
  yearsOperating: optionalInt(0, 200),
});

export const discoverySchema = z.object({
  autoInvites: checkbox,
  deliveryAreas: text(1000),
  keywords: optionalText(300),
  maxQuantity: optionalInt(1),
});


// Contact and Data Privacy Act requests (RA 10173 data subject rights).
export const CONTACT_TOPICS = {
  general: "General question",
  listing_report: "Report a listing",
  order: "Order, return or refund",
  supplier: "Becoming a supplier",
  privacy_access: "Privacy: access or copy of my data",
  privacy_correction: "Privacy: correct my data",
  privacy_erasure: "Privacy: delete or block my data",
  privacy_objection: "Privacy: object to processing / withdraw consent",
  privacy_portability: "Privacy: data portability",
  privacy_complaint: "Privacy: concern or complaint",
} as const;
export const contactSchema = z.object({
  topic: z.enum(Object.keys(CONTACT_TOPICS) as [keyof typeof CONTACT_TOPICS, ...(keyof typeof CONTACT_TOPICS)[]]),
  name: text(100),
  email: z.string().trim().email("Enter a valid email"),
  reference: optionalText(60),
  message: text(2000),
  privacyAck: checkbox.refine((v) => v, "Please confirm you have read the privacy policy"),
});

/** Map coordinate typed or filled by the pin: "" = not set (null); otherwise a number inside the Philippines box. */
const coordinate = (min: number, max: number) =>
  z
    .string()
    .trim()
    .refine((v) => v === "" || (Number.isFinite(Number(v)) && Number(v) >= min && Number(v) <= max), { message: "Pick a point in the Philippines" })
    .transform((v) => (v === "" ? null : Number(v)))
    .optional()
    .default(null);
const latitude = coordinate(4, 22);
const longitude = coordinate(116, 127);
/** Both coordinates or neither (the database checks the same). */
const bothOrNeither = (v: { lat: number | null; lng: number | null }) => (v.lat === null) === (v.lng === null);
const pairError = { message: "Set the pin on the map", path: ["lat"] };

const addressFields = z.object({
  label: z.string().trim().max(40).default(""),
  recipient: z.string().trim().min(1, "Required").max(100),
  phone: z.string().trim().regex(/^09\d{9}$/, "Use 09XXXXXXXXX"),
  line1: z.string().trim().min(1, "Required").max(200),
  line2: z.string().trim().max(200).default(""),
  barangay: z.string().trim().max(100).default(""),
  city: z.string().trim().min(1, "Required").max(100),
  province: z.string().trim().min(1, "Required").max(100),
  postalCode: z.union([z.literal(""), z.string().trim().regex(/^\d{4}$/, "4 digits")]).default(""),
  lat: latitude,
  lng: longitude,
});

/** A delivery address (buyer address book). */
export const addressSchema = addressFields.refine(bothOrNeither, pairError);

/** Where the courier picks up the supplier's parcels (courier bookings and waybills). serviceType: Lalamove vehicle key, "" = none. */
export const pickupSettingsSchema = addressFields
  .omit({ label: true, recipient: true })
  .extend({
    senderName: z.string().trim().min(2, "Required").max(100),
    parcelWeightKg: z.coerce.number({ message: "Enter a weight" }).min(0.01, "At least 0.01 kg").max(50, "50 kg at most"),
    serviceType: z.union([z.literal(""), z.string().trim().regex(/^[A-Z0-9_]{1,40}$/, "Choose a vehicle")]).default(""),
  })
  .refine(bothOrNeither, pairError);

/** Supplier courier fee per zone, in pesos; blank = the platform flat fee for that zone. */
export const shippingRatesSchema = z.object({
  metroManila: money,
  luzon: money,
  visayas: money,
  mindanao: money,
});

/** Couriers a supplier can ship with on its own account (manual tracking). Ids match shipments.carrier. */
export const manualCarrierSchema = z.enum(["jnt", "lbc", "gogoxpress", "ninjavan", "flash", "lalamove", "other"], { error: "Choose a courier" });

export const manualShipmentSchema = z
  .object({
    carrier: manualCarrierSchema,
    carrierName: optionalText(60),
    trackingRef: text(100),
  })
  .refine((v) => v.carrier !== "other" || v.carrierName.length >= 2, { message: "Name the courier", path: ["carrierName"] });

// ---------------------------------------------------------------- delivery estimates (docs/delivery/estimates.md)

const blankNumber = (s: z.ZodNumber) => z.preprocess((v) => (v === "" || v == null ? null : Number(v)), s.nullable());

/** A listing's packing profile. Weight is typed in kg and stored in whole grams; the carton size is all three sides or none. */
export const packingSchema = z
  .object({
    packUnits: int(1, 1_000_000),
    packWeightKg: blankNumber(z.number({ message: "Enter a weight" }).min(0.001, "At least 0.001 kg").max(5000, "5,000 kg at most")),
    packLengthCm: optionalInt(1, 2000),
    packWidthCm: optionalInt(1, 2000),
    packHeightCm: optionalInt(1, 2000),
    shipsByCourier: checkbox,
  })
  .superRefine((p, ctx) => {
    const sides = [p.packLengthCm, p.packWidthCm, p.packHeightCm];
    if (sides.some((s) => s === null) && sides.some((s) => s !== null)) {
      for (const k of ["packLengthCm", "packWidthCm", "packHeightCm"] as const) {
        if (p[k] === null) ctx.addIssue({ code: "custom", path: [k], message: "Enter all three sides, or none" });
      }
    }
  })
  .transform((p) => ({
    packUnits: p.packUnits,
    packWeightGrams: p.packWeightKg === null ? null : Math.max(1, Math.round(p.packWeightKg * 1000)),
    dimsCm: p.packLengthCm !== null && p.packWidthCm !== null && p.packHeightCm !== null ? ([p.packLengthCm, p.packWidthCm, p.packHeightCm] as const) : null,
    shipsByCourier: p.shipsByCourier,
  }));

/** Admin: one courier vehicle. Load in kg (whole grams stored); space in cm, all three sides or none. */
export const courierVehicleSchema = z
  .object({
    key: z.string().trim().toUpperCase().regex(/^[A-Z0-9_]{1,40}$/, "Capital letters, digits and _ only (Lalamove's vehicle key)"),
    description: text(100),
    maxLoadKg: z.coerce.number({ message: "Enter a weight" }).min(0.001, "At least 0.001 kg").max(50_000, "50,000 kg at most"),
    lengthCm: optionalInt(1, 3000),
    widthCm: optionalInt(1, 3000),
    heightCm: optionalInt(1, 3000),
    enabled: checkbox,
  })
  .superRefine((v, ctx) => {
    const sides = [v.lengthCm, v.widthCm, v.heightCm];
    if (sides.some((s) => s === null) && sides.some((s) => s !== null)) {
      for (const k of ["lengthCm", "widthCm", "heightCm"] as const) {
        if (v[k] === null) ctx.addIssue({ code: "custom", path: [k], message: "Enter all three sides, or none" });
      }
    }
  });

/** Admin: a vehicle's rate card. Pesos typed, whole centavos stored. */
export const deliveryRateSchema = z.object({
  vehicleKey: z.string().regex(/^[A-Z0-9_]{1,40}$/),
  baseFare: money.refine((v) => v !== null, "Required"),
  perKm: money.refine((v) => v !== null, "Required"),
  includedKm: int(0, 1000),
});
