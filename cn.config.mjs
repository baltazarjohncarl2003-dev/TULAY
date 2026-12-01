// The type scale in app/globals.css: register it as font sizes so cn() never drops one as a "text color".
// Read by `cn build` (withCn in next.config.ts), which compiles lib/cn-tables.ts from the sources.
const cnConfig = {
  extend: { classGroups: { "font-size": [{ text: ["display", "title", "heading", "card-title", "body", "meta", "micro"] }] } },
};

export default cnConfig;
