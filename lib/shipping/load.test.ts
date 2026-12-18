import { describe, expect, it } from "vitest";
import { fits, loadOf, type Packing, pickVehicle, steps, type Vehicle } from "./load";
import { rateCardCentavos, roadMeters, straightLineMeters } from "./estimate";

const MOTO: Vehicle = { key: "MOTORCYCLE", description: "Motorcycle", maxLoadGrams: 20_000, dimsCm: [50, 40, 50] };
const MPV: Vehicle = { key: "MPV", description: "MPV", maxLoadGrams: 200_000, dimsCm: [120, 100, 90] };
const VAN: Vehicle = { key: "VAN", description: "Van", maxLoadGrams: 600_000, dimsCm: [210, 120, 120] };
const ALL = [VAN, MOTO, MPV]; // unsorted on purpose

// 25 kg bags of resin, 25 units (kg) per bag, 70x45x15 cm.
const BAG: Packing = { units: 25, weightGrams: 25_000, dimsCm: [70, 45, 15], byCourier: true };
// 50 mugs per 12 kg carton, 40x30x30 cm.
const MUGS: Packing = { units: 50, weightGrams: 12_000, dimsCm: [40, 30, 30], byCourier: true };
const NONE: Packing = { units: 1, weightGrams: null, dimsCm: null, byCourier: true };

describe("loadOf", () => {
  it("rounds a part-filled carton up to a full one", () => {
    const l = loadOf([{ quantity: 51, packing: MUGS }], 1000);
    expect(l).toMatchObject({ cartons: 2, weightGrams: 24_000, volumeCm3: 2 * 36_000, sidesCm: [40, 30, 30], rough: false });
  });
  it("adds one usual parcel for listings without a profile, and marks the load rough", () => {
    const l = loadOf([{ quantity: 50, packing: MUGS }, { quantity: 7, packing: NONE }], 5000);
    expect(l.weightGrams).toBe(12_000 + 5000);
    expect(l.rough).toBe(true);
  });
  it("flags a line that never ships by courier", () => {
    expect(loadOf([{ quantity: 1, packing: { ...MUGS, byCourier: false } }], 0).byCourier).toBe(false);
  });
});

describe("pickVehicle", () => {
  it("takes the smallest vehicle that fits", () => {
    expect(pickVehicle(ALL, loadOf([{ quantity: 50, packing: MUGS }], 0), 80, null)?.key).toBe("MOTORCYCLE");
    expect(pickVehicle(ALL, loadOf([{ quantity: 100, packing: MUGS }], 0), 80, null)?.key).toBe("MPV"); // 24 kg
    expect(pickVehicle(ALL, loadOf([{ quantity: 400, packing: BAG }], 0), 80, null)?.key).toBe("VAN"); // 16 bags = 400 kg
  });
  it("never goes below the supplier's minimum vehicle", () => {
    expect(pickVehicle(ALL, loadOf([{ quantity: 1, packing: MUGS }], 0), 80, "MPV")?.key).toBe("MPV");
  });
  it("returns null when even the biggest vehicle is too small", () => {
    expect(pickVehicle(ALL, loadOf([{ quantity: 1000 * 25, packing: BAG }], 0), 80, null)).toBeNull();
  });
  it("checks space with the fill factor and the longest side", () => {
    const long: Packing = { units: 1, weightGrams: 1000, dimsCm: [130, 10, 10], byCourier: true };
    expect(fits(MPV, loadOf([{ quantity: 1, packing: long }], 0), 80)).toBe(false); // 130 cm > 120 cm
    expect(fits(VAN, loadOf([{ quantity: 1, packing: long }], 0), 80)).toBe(true);
  });
});

describe("steps", () => {
  it("lists where the vehicle steps up as the quantity grows", () => {
    // Mugs: motorcycle by weight 1 carton (20 kg / 12 kg), MPV 16 cartons by weight, van by space.
    const s = steps(MUGS, ALL, 80, null, 50);
    expect(s.map((x) => [x.fromQty, x.toQty, x.vehicle.key])).toEqual([
      [50, 50, "MOTORCYCLE"],
      [51, 800, "MPV"],
      [801, 2500, "VAN"], // space: 210*120*120*0.8 / 36000 = 67 cartons; weight allows 50
    ]);
  });
  it("is empty for a listing without a profile", () => {
    expect(steps(NONE, ALL, 80, null, 1)).toEqual([]);
  });
});

describe("estimate", () => {
  it("measures pins in whole metres", () => {
    // Quezon City (Maginhawa) to Cabuyao, Laguna: about 50 km in a straight line.
    const m = straightLineMeters({ lat: 14.6488, lng: 121.0509 }, { lat: 14.2486, lng: 121.117 });
    expect(m).toBeGreaterThan(44_000);
    expect(m).toBeLessThan(46_000);
    expect(Number.isInteger(m)).toBe(true);
  });
  it("prices every started kilometre past the included ones", () => {
    const rate = { baseFareCentavos: 15_000, perKmCentavos: 1500, includedKm: 2 };
    expect(rateCardCentavos(rate, 2000)).toBe(15_000);
    expect(rateCardCentavos(rate, 2001)).toBe(16_500);
    expect(rateCardCentavos(rate, 10_000)).toBe(15_000 + 8 * 1500);
  });
  it("stretches the straight line by the road factor", () => {
    const a = { lat: 14.6, lng: 121 };
    const b = { lat: 14.7, lng: 121 };
    expect(roadMeters(a, b, 130)).toBe(Math.round((straightLineMeters(a, b) * 130) / 100));
  });
});

describe("planDelivery", () => {
  const catalog = {
    vehicles: [MOTO, MPV, VAN],
    rates: new Map([["MPV", { baseFareCentavos: 15_000, perKmCentavos: 1500, includedKm: 2 }]]),
    fillPct: 80,
    roadPct: 130,
  };
  const qc = { lat: 14.6488, lng: 121.0509 };
  const pasig = { lat: 14.5764, lng: 121.0851 };
  it("prices the picked vehicle over the road distance", async () => {
    const { planDelivery } = await import("./plan");
    const p = planDelivery({ catalog, lines: [{ quantity: 100, packing: MUGS }], usualParcelGrams: 0, minimumKey: null, from: pasig, to: qc });
    expect(p.kind).toBe("vehicle");
    if (p.kind !== "vehicle") return;
    expect(p.vehicle.key).toBe("MPV");
    expect(p.meters).toBe(roadMeters(pasig, qc, 130));
    expect(p.estimateCentavos).toBe(rateCardCentavos(catalog.rates.get("MPV")!, p.meters!));
  });
  it("has no estimate without a pin or without the vehicle's rate", async () => {
    const { planDelivery } = await import("./plan");
    const noPin = planDelivery({ catalog, lines: [{ quantity: 100, packing: MUGS }], usualParcelGrams: 0, minimumKey: null, from: pasig, to: null });
    expect(noPin.kind === "vehicle" && noPin.estimateCentavos).toBeNull();
    const noRate = planDelivery({ catalog, lines: [{ quantity: 1, packing: MUGS }], usualParcelGrams: 0, minimumKey: null, from: pasig, to: qc });
    expect(noRate.kind === "vehicle" && noRate.vehicle.key === "MOTORCYCLE" && noRate.estimateCentavos).toBeNull();
  });
  it("says too big, not by courier, or not set up", async () => {
    const { planDelivery } = await import("./plan");
    const base = { usualParcelGrams: 0, minimumKey: null, from: pasig, to: qc };
    expect(planDelivery({ ...base, catalog, lines: [{ quantity: 100_000, packing: BAG }] }).kind).toBe("too_big");
    expect(planDelivery({ ...base, catalog, lines: [{ quantity: 1, packing: { ...MUGS, byCourier: false } }] }).kind).toBe("not_courier");
    expect(planDelivery({ ...base, catalog: { ...catalog, vehicles: [] }, lines: [] }).kind).toBe("unset");
  });
});
