/**
 * Browser component checks, independent of the seeded E2E suite.
 * Run after next build. No app server, environment file, network or accounts.
 * Real dashboard JSX, shell, navigation, dialogs and compiled Next CSS.
 * Only the named I/O boundaries below and Next navigation are substituted.
 */
import fs from "node:fs";
import path from "node:path";
import { chromium, expect } from "@playwright/test";
import { build } from "vite";

const output = "docs/workspaces/screenshots";
const base = "http://127.0.0.1:4018";
const files = new Map(fs.readdirSync(".next/static", { recursive: true })
  .filter(name => /\.(woff2|css)$/.test(name))
  .map(name => [path.basename(name), fs.readFileSync(path.join(".next/static", name))]));
const css = [...files.keys()].filter(name => name.endsWith(".css"));
if (!css.length) throw Error("Run the local Next build first");
fs.mkdirSync(output, { recursive: true });

const modules = {
  "next/image": "export default function Image(){throw Error('Unexpected external image request')}",
  "@/lib/supabase/client": "export function createClient(){throw Error('No storage in isolated tests')}",
  "@/lib/actions/orders": `function forbid(){throw Error("Unexpected order mutation")}
    export {forbid as setStock, forbid as setVariants, forbid as cancelCheckout, forbid as quoteCartShipping,
      forbid as removeCartItem, forbid as startCheckout, forbid as updateCartItem};`,
  "next/link": `import { createElement as h } from 'react';
    export default function Link({prefetch, ...props}) { return h('a',props); }`,
  "next/navigation": "export function notFound(){throw Error(404)} export const usePathname=()=>location.pathname, useRouter=()=>({push:url=>location.assign(url)});",
  "next/server": "export const connection=async()=>{};",
  "next/dynamic": "export default function dynamic(){return ()=>null}",
  "@/components/session-boundary": "export const SessionBoundary=()=>null;",
  "@/components/chat-panel": "export const ChatPanel=()=>null;",
  "@/app/(auth)/login/actions": "export function signOut(){throw Error('No session in fixtures')}",
  "@/lib/auth": "export const canAdmin=()=>false,requireRole=async()=>({id:'b1'}),requireVerifiedSeller=async()=>({id:'s1',businessName:'Laguna Print Studio'});",
  "@/app/(admin)/admin/orders/list-controls": "export const Pager=()=>null;",
  "@/lib/data/admin-money": "export const parseListParams=(sp)=>({page:1,status:sp.status||''});",
  "@/lib/payments": "export const testCheckoutAvailable=()=>false;",
  "@/lib/data/payouts": "export const orderPayableNets=async()=>({}),youReceive=()=>null,payoutEligibleAt=()=>null,payoutsForOrder=async()=>[];",
  "@/lib/shipping": "export const getCourier=()=>({name:null});",
  "@/lib/supabase/server": `export const createClient=async()=>({from:()=>({select:()=>({eq:()=>({eq:()=>({maybeSingle:async()=>({data:{id:"chat"}})})})})})});`,
  "@/components/balance-actions": "export const PayBalanceButton=()=>null,RequestBalanceButton=()=>null;",
  "./bulk-book": "export const BulkBook=()=>null;",
  "./proof-upload": "export const ProofUpload=()=>null;",
  "./fulfilment-actions": "export function FulfilmentActions(){throw Error('Unpaid order must not ship')} export const HandoverCard=()=>null;",
  "./artwork-upload": "export const ArtworkUpload=()=>null;",
  "./cancel-order": "export const CancelOrder=()=>null;",
  "./confirm-delivery": "export const ConfirmDelivery=()=>null;",
  "./proof-review": "export const ProofReview=()=>null;",
  "./report-problem": "export const ReportProblem=()=>null;",
  "./review-form": "export const ReviewForm=()=>null;",
  "./tracking-timeline": "export const CopyTrackingNumber=()=>null,TrackingTimeline=()=>null;",
  "@/lib/actions/catalog": `export const suggestListings=async()=>['Printed kraft mailers'];
    function forbid(){throw Error("Unexpected listing mutation")}
    export {forbid as addProductMedia,forbid as removeProductMedia,forbid as createProduct,forbid as updateProduct,
      forbid as deleteProduct,forbid as submitProduct};`,
  "@/lib/actions/chats": "export const fetchChatInbox=async()=>null,fetchUnreadChatCount=async()=>0;",
  "@/lib/data/chats": "export const loadUnreadChatCount=async()=>0;",
  "@/lib/data/claims": "export const listClaims=async()=>[],manualRefundsByOrder=async()=>({}),claimSettings=()=>null,claimsForOrder=()=>[],reviewForOrder=()=>null;",
  "@/lib/data/catalog": `export const listMyProducts=async()=>({supplierId:"s1",canList:true,products:[{
      title:"Printed kraft mailers",description:"Printed in full colour with a self-sealing strip.",status:"approved",id:"item",
      supplierId:"s1",stock:1500,listingType:"product",moq:50,unit:"pcs",returnClass:"custom",categorySlug:"mailers",
      indicativePriceCentavos:1250,leadDays:7,priceTiers:[{minQty:1000,unitPriceCentavos:980}]}]});`,
  "@/lib/data/notifications": "export const listMyNotifications=async()=>[],hasUnreadNotifications=async()=>false;",
  "@/lib/data/settings": "export const getNumberSettings=async()=>({invite_reply_hours:24});",
  "@/lib/data/orders": `const order={id:"01",ref:"ORD-0748",buyerId:"b1",supplierId:"s1",supplierName:"Laguna Print Studio",
    status:"in_production",paymentOption:"split",createdAt:"2026-12-01",paidAt:"2026-12-02",payment:null,
    paidOnlineCentavos:150000,downpaymentCentavos:150000,totalCentavos:500001,itemsCentavos:500001,feesCentavos:0,
    gatewayFeeCentavos:0,shippingCentavos:0,commissionCentavos:0,shippingDueCentavos:0,fulfilmentMode:"buyer_pickup",
    refunds:[],proofs:[],artwork:[],history:[],items:[{id:"line",title:"Printed kraft mailers",quantity:3,unit:"boxes",unitPriceCentavos:166667,lineTotalCentavos:500001}]};
    export const getOrder=async id=>id===order.id?order:null,rfqForSelection=async()=>null,payoutDelayDays=async()=>7,
    payUrlFor=()=>null,signedOrderFileUrls=async()=>({}),listOrderPage=async(side,{status})=>({rows:!status||status===order.status?[order]:[],pages:1,total:!status||status===order.status?1:0});
    export const getCart=async()=>[],listPayouts=async()=>[{status:"scheduled",amount_centavos:12345678901}],
    listOpenOrders=async(side)=>location.search.includes("empty")?[]:[{id:"01",ref:"ORD-0748",status:side==="buyer"?"pending_payment":"paid",proofs:[]}];`,
  "@/lib/data/deals": `export const getDealCounts=async()=>({buyerOpenRfqs:location.search.includes("empty")?0:1}),
    loadDashboardDeals=async(side)=>({viewer:{userId:"b1",supplierId:"s1"},buyers:{b1:{name:"Andrea"}},
    rfqs:location.search.includes("empty")?[]:[{id:"r1",buyerId:side==="buyer"?"b1":"b2",createdAt:"2026-12-09",product:"Custom kraft mailers · 3 sizes",quantity:1250000,unit:"pieces",ref:"RFQ-1072",status:"invited"}],
    invites:[{supplierId:"s1",rfqId:"r1",status:"invited"}],quotes:[],selections:[]});`,
  "@/lib/data/supplier": `export const mySupplierId=async()=>"s1",getMyApplication=async()=>({
    businessName:location.search.includes("long")?"Laguna Commercial Print and Packaging Enterprises International Corporation":"Laguna Print Studio",
    status:location.search.includes("pending")?"pending":"verified",history:[],documents:[],submittedAt:"2026-12-05",
    description:"Custom packaging for independent stores and local brands.",city:"Calamba",province:"Laguna",moq:100,leadDays:5}),
    nextStep=o=>o.paymentOption==="split"?{action:false,label:"Waiting for the buyer to pay the balance"}:{action:true,label:"Prepare proof for buyer approval"};`,
  "entry.js": `
    import { createElement as h, isValidElement, cloneElement } from "react";
    import { createRoot } from "react-dom/client";
    import { modeForPath } from "@/lib/mode";
    import { ProductForm } from "@/app/(supplier)/supplier/products/product-form";
    import { CartClient } from "@/app/(buyer)/buyer/cart/cart-client";
    import { listMyProducts } from "@/lib/data/catalog";
    import ProductPreview from "@/app/(preview)/supplier/preview/product/[id]/page";
    import PreviewLayout from "@/app/(preview)/supplier/preview/layout";
    import Purchases from "@/app/(buyer)/buyer/orders/page";
    import Purchase from "@/app/(buyer)/buyer/orders/[id]/page";
    import Sales from "@/app/(supplier)/supplier/orders/page";
    import Sale from "@/app/(supplier)/supplier/orders/[id]/page";
    import { rememberSubmission } from "@/lib/form-snapshot";
    import { WorkspaceShell } from "@/components/workspace-shell";
    import { BuyerDashboard } from "@/components/buyer-dashboard";
    import { SupplierDashboard } from "@/components/supplier-dashboard";
    import { getMyApplication } from "@/lib/data/supplier";
    async function resolveServer(node) {
      if(Array.isArray(node))return Promise.all(node.map(resolveServer));
      if(!isValidElement(node))return node;
      if(node.type?.constructor?.name==="AsyncFunction")return resolveServer(await node.type(node.props));
      return "children" in node.props ? cloneElement(node,{},await resolveServer(node.props.children)) : node;
    }
    const seller=modeForPath(location.pathname)==="selling";
    const user={id:"b1",fullName:"Andrea",supplier:location.search.includes("new")?null:await getMyApplication()};
    const routes={"/supplier/orders":Sales,"/buyer/orders":Purchases,"/supplier/orders/01":Sale,"/buyer/orders/01":Purchase};
    const render=routes[location.pathname];
    const preview=location.pathname==="/supplier/preview/product/item";
    const children=preview ? await ProductPreview({params:Promise.resolve({id:"item"})})
      : location.pathname==="/supplier/products" ? h(ProductForm,{...await listMyProducts(),initialEdit:null,initialQuery:"",newProductKey:"draft"})
      : location.pathname==="/buyer/cart" ? h(CartClient,{enabled:false,holdMinutes:10,openCheckout:null,
        options:{addresses:[],shippingFees:{},shippingFeeCentavos:0,codMaxOrderCentavos:0,codDownpaymentBps:0},
        lines:[{supplierId:"s2",supplierName:"Laguna Print Studio",productId:"item",id:"row",title:"Printed kraft mailers",
          unitPriceCentavos:1250,quantity:50,unit:"pcs",available:true,stock:200,moq:50}]})
      : render?await render({searchParams:Promise.resolve(Object.fromEntries(new URLSearchParams(location.search))),params:Promise.resolve({id:"01"})}):location.pathname==="/buyer/account"
      ? h("form",{onSubmit:e=>{e.preventDefault(); window.confirmSubmission=rememberSubmission(e.currentTarget);}},h("button",{},"Submit fixture"),h("label",{},"Contact name",h("input",{name:"contact",defaultValue:"Andrea"})))
      : seller ? await SupplierDashboard() : BuyerDashboard();
    const tree=preview?PreviewLayout({children}):WorkspaceShell({user,role:seller?"supplier":"buyer",children});
    createRoot(document.querySelector("#root")).render(await resolveServer(tree));`,
};
const built = await build({
  configFile: false, envFile: false, logLevel: "error",
  build: { write: false, minify: false, target: "esnext",
    rolldownOptions: { input: "entry.js", output: { codeSplitting: false } } },
  plugins: [{
    name: "in-memory-fixtures", enforce: "pre",
    resolveId(id) {
      if (Object.hasOwn(modules, id)) return "\0" + id;
      if (id.startsWith("@/")) return this.resolve(path.resolve(id.slice(2)), undefined, { skipSelf: true });
    },
    load(id) { if (id.startsWith("\0")) return modules[id.slice(1)]; },
  }],
});
const bundle = built.output.find(o => o.isEntry).code;
const html = `<!doctype html><html class="h-full antialiased" lang="en-PH" style="--font-geist-sans:Geist">
<head><meta name="viewport" content="width=device-width,initial-scale=1">
${css.map(name=>'<link rel="stylesheet" href="/chunks/'+name+'">').join("")}</head>
<body><div class="flex min-h-screen flex-col" id="root"></div><script type="module" src="/ui.js"></script></body></html>`;
const browser = await chromium.launch({channel:"chrome"});
try {
  const context = await browser.newContext({ reducedMotion:"reduce", serviceWorkers:"block" });
  const errors = [];
  context.on("page", p=>p.on("pageerror", e=>{errors.push(e.message); console.error(e.message);}));
  await context.route("**/*", route => {
    const url = new URL(route.request().url());
    if (url.origin !== base) return route.abort();
    const file = path.basename(url.pathname);
    if (files.has(file)) return route.fulfill({body:files.get(file),contentType:file.endsWith(".css")?"text/css":"font/woff2"});
    if (file === "ui.js") return route.fulfill({body:bundle,contentType:"text/javascript"});
    if (route.request().resourceType()==="document") return route.fulfill({body:html,contentType:"text/html"});
    return route.abort();
  });
  const page = await context.newPage();
  const capture = name => page.screenshot({path:output+"/"+name+".png",animations:"disabled"});
  async function checkShell(side) {
    const seller = side==="supplier";
    await expect(page.locator("[data-workspace]")).toHaveAttribute("data-workspace",side);
    await expect(page.locator("header").getByText(seller?"Seller workspace":"Buyer workspace",{exact:true})).toBeVisible();
    const workspaceSwitch=page.locator("[data-workspace-switch]");
    await expect(workspaceSwitch).toBeVisible();
    const bounds=await workspaceSwitch.boundingBox();
    expect(bounds.height).toBeGreaterThanOrEqual(44);
    expect(bounds.x+bounds.width).toBeLessThanOrEqual(page.viewportSize().width);
    await expect(page.locator("header a").first()).toHaveAttribute("href","/"+side);
    await expect(page.locator('a[href="/buyer/cart"]')).toHaveCount(seller?0:1);
    await expect(page.locator(seller?'a[href^="/buyer/"]':'a[href^="/supplier/"]:not([data-workspace-switch])')).toHaveCount(0);
    await page.evaluate(()=>document.fonts.ready);
    expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(page.viewportSize().width);
  }
  for (const width of [320,390,768,1024,1440]) {
    await page.setViewportSize({width,height:width<500?844:960});
    await page.goto(base+"/buyer");
    await checkShell("buyer");
    if ([390,1440].includes(width)) await capture("buyer-"+width);
    await page.locator("[data-workspace-switch]").click();
    await checkShell("supplier");
    await expect(page.locator("header")).toContainText("Laguna Print Studio");
    if ([320,390,1440].includes(width)) await capture("seller-"+width);
    if (width<1024) {
      const more=page.getByRole("button",{name:"More",exact:true});
      await more.focus();
      await page.keyboard.press("Enter");
      await expect(page.getByRole("dialog").getByText("Finance")).toBeVisible();
      await page.keyboard.press("Escape");
      await expect(more).toBeFocused();
    }
    await page.goto(base+"/supplier?long");
    await checkShell("supplier");
    console.log(width,"buyer, seller, long name and navigation passed");
  }
  await page.goto(base+"/buyer");
  const input=page.getByRole("combobox",{name:"Search products or suppliers"});
  await input.fill("kraft");
  await expect(page.getByRole("option",{name:/Printed kraft mailers/})).toBeVisible();
  await input.fill("qzshop");
  await expect(page.getByRole("option",{name:/Search suppliers/})).toBeVisible();
  await input.press("ArrowDown");
  await input.press("Enter");
  await expect(page).toHaveURL(base+"/suppliers?q=qzshop");
  await checkShell("buyer");
  await page.locator("header").getByRole("link",{name:"BUYSON",exact:true}).click();
  await expect(page).toHaveURL(base+"/buyer");
  await page.goto(base+"/supplier");
  await page.getByRole("searchbox",{name:/Search products, sales orders/}).fill("ORD-0748");
  await page.getByRole("button",{name:"Search store"}).click();
  await expect(page).toHaveURL(base+"/supplier/search?q=ORD-0748");
  await checkShell("supplier");
  await page.locator("header").getByRole("link",{name:"BUYSON",exact:true}).click();
  await expect(page).toHaveURL(base+"/supplier");
  await page.getByRole("button",{name:"Messages",exact:true}).click();
  const failure=page.getByRole("dialog",{name:/Selling as Laguna Print Studio/});
  await expect(failure.getByText("Could not load chats.")).toBeVisible();
  await failure.getByRole("button",{name:"Retry"}).click();
  await page.keyboard.press("Escape");
  await expect(failure).toHaveCount(0);
  console.log("Search suggestions, keyboard choice, seller search destination, logos and failed inbox recovery passed");
  await page.goto(base+"/supplier?pending");
  await expect(page.locator('a[href="/supplier/products"]')).toHaveCount(0);
  await expect(page.getByRole("heading",{name:/Application Status/})).toBeVisible();
  await capture("seller-pending");
  await page.goto(base+"/buyer?empty");
  await expect(page.getByText("No sourcing tasks waiting.")).toBeVisible();
  await capture("buyer-empty");
  await page.goto(base+"/buyer?new");
  await expect(page.getByText("Start selling",{exact:true})).toHaveAttribute("href","/supplier/profile");
  await page.goto(base+"/buyer/account");
  await page.getByLabel("Contact name").fill("Edited");
  await page.getByText("Submit fixture").click();
  await page.getByLabel("Contact name").fill("Edited after submit");
  await page.evaluate(()=>window.confirmSubmission());
  await page.locator("[data-workspace-switch]").click();
  await page.getByRole("button",{name:"Stay"}).click();
  await expect(page.getByLabel("Contact name")).toHaveValue("Edited after submit");
  await page.locator("[data-workspace-switch]").click();
  await page.getByRole("button",{name:"Discard changes"}).click();
  await checkShell("supplier");
  const other=await context.newPage();
  await other.goto(base+"/buyer");
  await expect(other.locator("[data-workspace]")).toHaveAttribute("data-workspace","buyer");
  await page.reload();
  await checkShell("supplier");
  await page.locator("[data-workspace-switch]").click();
  await checkShell("buyer");
  await page.goBack();
  await checkShell("supplier");
  await page.goForward();
  await checkShell("buyer");
  await page.setViewportSize({width:720,height:480});
  await checkShell("buyer");
  await page.getByRole("button",{name:"Account menu"}).click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  for (const width of [320,390,768,1024,1440]) {
    await page.setViewportSize({width,height:width<500?844:960});
    for (const side of ["buyer","supplier"]) {
      const buyer=side==="buyer";
      await page.goto(base+"/"+side);
      const nav=page.getByRole("navigation",{name:width<1024?"Workspace mobile":buyer?"Buyer workspace":"Seller workspace",exact:true});
      await nav.getByRole("link",{name:buyer?"Purchases":width<1024?"Orders":"Sales Orders",exact:true}).click();
      await checkShell(side);
      const view=page.getByRole("link",{name:buyer?"View purchase":"View order",exact:true});
      await expect(view).toHaveAttribute("href","/"+side+"/orders/01");
      if (buyer) {
        await page.getByRole("link",{name:"Cancelled",exact:true}).click();
        await expect(page.getByText("No purchases with this status.")).toBeVisible();
        await page.getByRole("link",{name:"View all purchases"}).click();
      }
      await view.click();
      await checkShell(side);
      await expect(page).toHaveURL(base+"/"+side+"/orders/01");
      await expect(page.getByRole("heading",{name:"ORD-0748"})).toBeVisible();
      await expect(page.getByText("₱3,500.01 balance outstanding",{exact:true})).toBeVisible();
      await expect(page.getByRole("link",{name:buyer?"Message supplier":"Message buyer"}))
        .toHaveAttribute("href",buyer?"/buyer/messages?supplier=s1":"/supplier/messages?c=chat");
      if (width===1440) await capture(buyer?"purchase-balance":"sale-balance");
    }
    console.log(width,"purchase filters, View purchase, View order and outstanding balance passed");
  }
  for (const width of [320,390,768,1024,1440]) {
    await page.setViewportSize({width,height:width<500?844:960});
    await page.goto(base+"/buyer/cart");
    await checkShell("buyer");
    const quantity=page.getByRole("spinbutton",{name:"Quantity for Printed kraft mailers"});
    await quantity.fill("75");
    await page.locator("[data-workspace-switch]").click();
    await page.getByRole("button",{name:"Stay"}).click();
    await expect(quantity).toHaveValue("75");
    await page.getByRole("button",{name:"Cancel",exact:true}).click();
    await expect(quantity).toHaveValue("50");
    await page.goto(base+"/supplier/products");
    await checkShell("supplier");
    await page.getByLabel("Listing status").selectOption("draft");
    await expect(page.getByText("No products match your filters.")).toBeVisible();
    await page.locator("[data-workspace-switch]").click();
    await checkShell("buyer");
    await page.goto(base+"/supplier/products");
    if (width===1440) await capture("seller-products");
    await page.getByRole("button",{name:"Add option",exact:true}).click();
    await page.locator("[data-workspace-switch]").click();
    await page.getByRole("button",{name:"Stay"}).click();
    await page.getByRole("button",{name:"Remove option 1",exact:true}).click();
    await page.getByRole("button",{name:"Delete listing"}).click();
    await expect(page.getByRole("dialog")).toContainText("Existing orders and messages");
    await page.getByRole("dialog").getByText("Cancel",{exact:true}).click();
    await page.getByRole("button",{name:"Edit product",exact:true}).click();
    await page.getByLabel("Product title",{exact:true}).fill("New packaging");
    await checkShell("supplier");
    const popup=page.waitForEvent("popup");
    await page.getByRole("link",{name:/Preview product/}).first().click();
    const product=await popup;
    await expect(product.getByText("Read-only preview")).toBeVisible();
    await expect(product.getByRole("heading",{name:"Printed kraft mailers"})).toBeVisible();
    await expect(product.locator("button,form,input,textarea,select,a[href^='/buyer/']")).toHaveCount(0);
    await product.close();
    await expect(page.getByLabel("Product title",{exact:true})).toHaveValue("New packaging");
    await page.locator("[data-workspace-switch]").click();
    await page.getByRole("button",{name:"Stay",exact:true}).click();
    await expect(page.getByLabel("Product title",{exact:true})).toHaveValue("New packaging");
    console.log(width,"cart edits, listing filters, archive cancellation and read-only product preview passed");
  }
  expect(errors).toEqual([]);
  console.log("Pending, empty, onboarding, dirty switch, tabs, history, 200% equivalent viewport and account dialog passed");
} finally {
  await browser.close();
}
