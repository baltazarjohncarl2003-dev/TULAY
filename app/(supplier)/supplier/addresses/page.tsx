// One address book per account (buyers and suppliers share it). The selling hub has its own route so it never links
// into the buying hub (owner's requirement 2026-12-04); suppliers choose their courier pickup address here.
export { default, metadata } from "@/app/(buyer)/buyer/addresses/page";
