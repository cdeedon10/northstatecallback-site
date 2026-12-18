// Words for instant sample websites, one set per trade.
// Rule: nothing here may claim a fact we don't know about the shop (no "licensed", "24/7",
// "free estimates", years in business, guarantees or prices). The owner fills those in later.
// {town} is replaced with the shop's town.

const T = {
  plumbing: {
    label: "Plumbing", noun: "plumber", accent: "#3b82f6",
    pitch: "Leaks, clogs, water heaters and repipes for homes and businesses in {town}.",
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
    pitch: "Wiring, panels, lighting and repairs for homes and businesses in {town}.",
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
    pitch: "Heating, cooling and air quality for homes and businesses in {town}.",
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
    pitch: "Remodels, additions and repairs for homes and businesses in {town}.",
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
  ["We do the work", "We get it done and walk you through what we did."],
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
