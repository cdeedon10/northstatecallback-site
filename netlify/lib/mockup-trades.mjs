// Words for instant sample websites, one set per trade.
// Rule: nothing here may claim a fact we don't know about the shop (no "licensed", "24/7",
// "free estimates", years in business, guarantees or prices). The owner fills those in later.
// {town} is replaced with the shop's town.

const T = {
  plumbing: {
    label: "Plumbing", noun: "plumber", accent: "#3b82f6",
    pitch: "Leaks, clogs, water heaters and repipes in {town}.",
    services: [
      ["drains", "Drain cleaning", "Slow sinks, backed-up toilets and main line clogs, cleared and checked."],
      ["water-heaters", "Water heaters", "Repair and replacement for tank and tankless water heaters."],
      ["leaks", "Leak repair", "Dripping pipes, hidden leaks and burst lines found and fixed."],
      ["repipes", "Repiping", "Old or failing pipes replaced so your water runs clean and steady."],
      ["fixtures", "Fixtures", "Faucets, toilets, showers and disposals put in the right way."],
      ["sewer", "Sewer lines", "Sewer line problems tracked down and repaired."],
    ],
  },
  electrical: {
    label: "Electrical", noun: "electrician", accent: "#f5b301",
    pitch: "Wiring, panels, lighting and repairs in {town}.",
    services: [
      ["panels", "Panel upgrades", "Older or overloaded panels upgraded to handle what you run today."],
      ["wiring", "Wiring and rewiring", "New circuits, rewires and remodel wiring, done clean and neat."],
      ["lighting", "Lighting", "Indoor, outdoor and recessed lighting put in and wired right."],
      ["repairs", "Electrical repairs", "Dead outlets, tripping breakers and flickering lights tracked down."],
      ["ev", "EV chargers", "Car chargers installed on the right circuit for your home."],
      ["generators", "Generators", "Backup power hookups so the lights stay on when the power goes out."],
    ],
  },
  hvac: {
    label: "Heating & Air", noun: "heating and air company", accent: "#ef6c35",
    pitch: "Heating, cooling and air quality in {town}.",
    services: [
      ["ac", "AC repair", "Warm air, strange noises or no air at all, found and fixed."],
      ["heating", "Heating repair", "Furnaces and heat pumps brought back to a steady, even heat."],
      ["installs", "New systems", "Help picking and installing the right size system for your home."],
      ["mini-splits", "Ductless mini-splits", "Quiet heating and cooling for rooms the main system misses."],
      ["maintenance", "Tune-ups", "Seasonal checkups that keep your system running when you need it."],
      ["ducts", "Ductwork", "Leaky or undersized ducts sealed, repaired or replaced."],
    ],
  },
  roofing: {
    label: "Roofing", noun: "roofer", accent: "#d9534f",
    pitch: "Roof repairs, replacements and inspections in {town} and nearby.",
    services: [
      ["repairs", "Roof repair", "Leaks, missing shingles and storm damage fixed before they spread."],
      ["replacement", "Roof replacement", "Tear-off and new roofs built to last through the seasons."],
      ["inspections", "Roof inspections", "A clear look at your roof and what it needs, if anything."],
      ["gutters", "Gutters", "Gutters that carry water away from your roof and foundation."],
      ["metal", "Metal roofing", "Long-lasting metal roofs for homes, shops and barns."],
      ["flat", "Flat roofs", "Flat and low-slope roofs repaired and recoated."],
    ],
  },
  septic: {
    label: "Septic & Excavation", noun: "septic and excavation company", accent: "#22a06b",
    pitch: "Septic pumping, repairs, new systems and dirt work around {town}.",
    services: [
      ["pumping", "Septic pumping", "Tanks pumped and checked so your system keeps working."],
      ["repairs", "Septic repair", "Backups, smells and soggy yards tracked down and repaired."],
      ["new-systems", "New septic systems", "New tanks and leach fields put in for new builds and replacements."],
      ["excavation", "Excavation", "Digging, trenching and grading for projects big and small."],
      ["site-prep", "Site prep", "Lots cleared, leveled and ready to build on."],
      ["inspections", "Septic inspections", "Inspections for home sales and peace of mind."],
    ],
  },
  well: {
    label: "Well & Pump", noun: "well and pump company", accent: "#1fa3b8",
    pitch: "Well pumps, pressure tanks and water systems around {town}.",
    services: [
      ["pumps", "Well pump repair", "No water or low pressure, found and fixed."],
      ["new-pumps", "Pump replacement", "New submersible and jet pumps sized for your well."],
      ["tanks", "Pressure tanks", "Pressure tanks and switches that keep water steady."],
      ["drilling", "Well drilling", "New wells for homes, ranches and new builds."],
      ["water", "Water treatment", "Filters and treatment for cleaner well water."],
      ["inspections", "Well inspections", "Flow and system checks for home sales and peace of mind."],
    ],
  },
  concrete: {
    label: "Concrete", noun: "concrete contractor", accent: "#9aa3ad",
    pitch: "Driveways, patios, slabs and foundations poured right in {town}.",
    services: [
      ["driveways", "Driveways", "Strong, clean driveways built for daily use."],
      ["patios", "Patios", "Patios and walkways that make the yard easy to use."],
      ["slabs", "Slabs and pads", "Shop floors, RV pads and garage slabs."],
      ["foundations", "Foundations", "Foundations and footings for new builds and additions."],
      ["decorative", "Stamped concrete", "Stamped and colored concrete with a finished look."],
      ["repair", "Concrete repair", "Cracked or sinking concrete fixed or replaced."],
    ],
  },
  garage: {
    label: "Garage Doors", noun: "garage door company", accent: "#e0a526",
    pitch: "Garage door repair, openers and new doors in {town}.",
    services: [
      ["repair", "Door repair", "Stuck, noisy or off-track doors put back in working order."],
      ["springs", "Springs and cables", "Broken springs and cables replaced the safe way."],
      ["openers", "Openers", "New openers and keypads put in and set up."],
      ["new-doors", "New doors", "Help picking a new door that fits your home."],
      ["commercial", "Commercial doors", "Roll-up and shop doors for businesses."],
      ["tune-ups", "Tune-ups", "Checkups that keep the door quiet and safe."],
    ],
  },
  fencing: {
    label: "Fencing", noun: "fence company", accent: "#b7793f",
    pitch: "Wood, vinyl, chain link and ranch fencing around {town}.",
    services: [
      ["wood", "Wood fences", "Privacy and picket fences built straight and solid."],
      ["vinyl", "Vinyl fences", "Low-upkeep vinyl fencing that looks clean for years."],
      ["chain-link", "Chain link", "Chain link for yards, shops and job sites."],
      ["ranch", "Ranch fencing", "Field, livestock and property line fencing."],
      ["gates", "Gates", "Walk gates and drive gates that swing and latch right."],
      ["repair", "Fence repair", "Leaning posts and broken boards fixed or replaced."],
    ],
  },
  general: {
    label: "Construction", noun: "contractor", accent: "#2dd4bf",
    pitch: "Remodels, additions and repairs in {town}.",
    services: [
      ["remodels", "Remodels", "Kitchens, baths and whole rooms rebuilt the way you want them."],
      ["additions", "Additions", "More room for your family, built to match your home."],
      ["repairs", "Home repairs", "Rot, damage and worn-out parts of the house fixed right."],
      ["decks", "Decks and patios", "Outdoor spaces built to enjoy and to last."],
      ["new-builds", "New builds", "New homes and shops from the ground up."],
      ["commercial", "Commercial work", "Tenant improvements and repairs for businesses."],
    ],
  },
};

// Which set fits this shop: Google's types first, then words in the name.
export function pickTrade(place = {}) {
  const types = [place.primaryType, ...(place.types || [])].filter(Boolean).join(" ");
  const name = String((place.displayName && place.displayName.text) || place.name || "").toLowerCase();
  const all = (types + " " + name + " " + String((place.primaryTypeDisplayName && place.primaryTypeDisplayName.text) || "")).toLowerCase();
  const has = (re) => re.test(all);
  if (has(/septic|excavat|backhoe|grading|earthwork/)) return "septic";
  if (has(/\bwell|pump|drilling/)) return "well";
  if (has(/hvac|heating|air condition|cooling|furnace|refrigerat|mechanical/)) return "hvac";
  if (has(/plumb|rooter|drain|sewer/)) return "plumbing";
  if (has(/electric/)) return "electrical";
  if (has(/roof|gutter/)) return "roofing";
  if (has(/concrete|cement|masonry|paving/)) return "concrete";
  if (has(/garage door|garage_door|overhead door/)) return "garage";
  if (has(/fenc/)) return "fencing";
  return "general";
}

export function trade(key) { return T[key] || T.general; }
export const TRADE_KEYS = Object.keys(T);

export const STEPS = [
  ["Call or send a request", "Tell us what's going on and where you are. A photo helps."],
  ["We talk it through", "We ask a few questions and go over your options."],
  ["Pick a time", "We set a day and time that works for you."],
  ["We do the work", "We show up at the set time and get it done."],
];

export function faqs(t, town) {
  return [
    ["What areas do you work in?", `We're based in ${town} and work in the towns around it. Send a request with your address and we'll let you know.`],
    ["How do I get a quote?", "Fill out the quote form or call us. Tell us what you need and we'll get back to you."],
    ["How soon can you come out?", "It depends on the week. Call or send a request and we'll give you the soonest time we have."],
    [`What kind of ${t.label.toLowerCase()} work do you do?`, t.services.map((s) => s[1].toLowerCase()).join(", ").replace(/, ([^,]*)$/, " and $1") + "."],
    ["Do you work on homes and businesses?", "Tell us about your job when you reach out and we'll let you know if it's a fit."],
  ];
}

// Fallback photos when a Google listing has few or none. Free Unsplash license (hotlinked from
// Unsplash's own image host, as their guidelines ask). Every one was looked at by hand for its trade.
// Pages label these as example photos, never as the shop's own work.
const DIG = ["1628645419184-26a1f2757340", "1580901369227-308f6f40bdeb", "1768085091650-e8e89ef57b76", "1630288214173-a119cf823388", "1780054984791-ef3f58ca753e"];
const STOCK = {
  // Order matters: 0 = hero, 1-3 = about collage, 4+ = service cards (pumping, repair, new systems, excavation).
  septic: ["1768085091650-e8e89ef57b76", "1757191462487-6c6c0fe97edd", "1757191462578-7c59fa85b016", "1580901369227-308f6f40bdeb", "1568036573246-116f6998c0c5", "1693907986952-3cd372e4c9d8", "1630288214173-a119cf823388", "1628645419184-26a1f2757340"],
  well: [...DIG, "1693907986952-3cd372e4c9d8"],
  plumbing: ["1676210134188-4c05dd172f89", "1749532125405-70950966b0e5", "1676210134190-3f2c0d5cf58d", "1650551182991-b07558247564", "1620653713380-7a34b773fef8"],
  electrical: ["1621905251189-08b45d6a269e", "1758101755915-462eddc23f57", "1660330589693-99889d60181e", "1635335874521-7987db781153", "1682345262055-8f95f3c513ea"],
  hvac: ["1776860155275-eee24bfb1dee", "1776860150250-757406c52438", "1667983453881-4992fe86ab1b", "1642749776312-aa42ce20c9f5"],
  roofing: ["1635424824849-1b09bdcc55b1", "1635424709845-3a85ad5e1f5e", "1643225523483-e2c434191bba", "1633759593085-1eaeb724fc88", "1763665814538-8ba04597286c"],
  concrete: ["1774931363306-5a896cd4dd02", "1531834685032-c34bf0d84c77", "1712711649566-16c7cfcf341c", "1694521787162-5373b598945c"],
  garage: ["1770756051811-1612ac8bedfa", "1786550860403-4a58f184643e", "1605276374104-dee2a0ed3cd6", "1605146768851-eda79da39897", "1635108199445-ab9f516646e2"],
  fencing: ["1769831190663-95fe8454d8c9", "1537407034356-b8f5f1ac2aa8", "1785013925852-98039a305ebc", "1601042860368-debed90085e0"],
  general: ["1505798577917-a65157d3320a", "1517581177682-a085bb7ffb15", "1618832515490-e181c4794a45", "1786053538161-501fbdd89629"],
};
export function stockPhotos(key) {
  return (STOCK[key] || STOCK.general).map((id) => ({ src: "https://images.unsplash.com/photo-" + id + "?auto=format&fit=crop&q=70", author: "", authorUri: "", stock: true }));
}
