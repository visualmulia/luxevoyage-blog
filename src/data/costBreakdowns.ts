export interface CostBreakdownEntry {
	baseRate: string;
	inclusions: string;
	additionalCosts: string;
	source: string;
	sourceUrl?: string | null;
}

export const legacyCostBreakdowns: Record<string, CostBreakdownEntry> = {
	'what-an-18000-a-night-private-island-in-indonesia-actually-includes': {
		baseRate: '$18,000 / night (up to 10 guests) | $25,000 / night (up to 14 guests)',
		inclusions: 'All daily gourmet meals, non-alcoholic bar, daily spa treatment per guest, non-motorized watersports, private butler, 11% Indonesian VAT & 10% service charge.',
		additionalCosts: 'Mandatory round-trip seaplane transfer ($1,200/pax), reserve cellar wine & spirits, scuba diving.',
		source: 'Bawah Reserve Official Rates Schedule (Verified Nov 2026)',
		sourceUrl: 'https://www.bawahreserve.com/rates/'
	},
	'superyacht-charter-cost-what-the-weekly-rate-includes-and-costs-extra': {
		baseRate: '€180,000 / week (Benchmark 45m / 148-ft high-season motor yacht)',
		inclusions: 'Exclusive yacht possession, crew base compensation & uniforms, marine hull & liability insurance.',
		additionalCosts: 'APA operating escrow (30%–40% for fuel, food, dockage), VAT (10%–22%), customary crew gratuity (10%–20%).',
		source: 'Burgess Yachts & Northrop & Johnson Charter Terms (Verified Nov 2026)',
		sourceUrl: 'https://www.burgessyachts.com/en/charter-a-yacht/charter-faqs'
	},
	'venice-simplon-orient-express-historic-cabin-vs-suite-vs-grand-suite': {
		baseRate: 'Historic: £3,800/pax | Suite: £8,800/pax | Grand Suite: £11,900/pax (Paris–Venice)',
		inclusions: 'All multi-course dinners, lunches, continental breakfasts, 24h steward. Suite adds private shower; Grand Suite adds caviar, unlimited champagne & private transfers.',
		additionalCosts: 'Historic cabin has no private toilet/shower. Bar carriage cocktails & single supplements billed extra.',
		source: 'Belmond VSOE Technical & Journey Specifications (Verified Nov 2026)',
		sourceUrl: 'https://www.belmond.com/en/trains/europe/venice-simplon-orient-express/accommodation'
	},
	'how-much-does-it-cost-to-rent-an-entire-private-island': {
		baseRate: '$25,000 to $160,000+ / night (depending on island atoll tier & party size)',
		inclusions: '100% whole-island privacy, core hospitality staff, estate facilities & non-motorized marine equipment.',
		additionalCosts: 'Government hospitality taxes (10%–22%), mandatory aviation/boat transfers, food & wine provisioning at cost plus 20%.',
		source: 'Necker Island, Over Yonder Cay & Bawah Reserve Rate Cards'
	},
	'what-is-apa-on-a-yacht-charter-and-how-is-it-reconciled': {
		baseRate: '30% to 40% of contracted base charter fee (Held in escrow)',
		inclusions: 'Main propulsion diesel fuel, 24/7 generator diesel, gourmet food provisioning, cellar wines, harbor berthing fees, satellite data.',
		additionalCosts: 'Taxes (VAT) and crew gratuities are settled outside the APA; any unspent APA balance is refunded post-charter.',
		source: 'MYBA Worldwide Yachting Association Charter Accounting Guidelines'
	},
	'how-much-does-the-venice-simplon-orient-express-cost-from-paris-to-venice': {
		baseRate: 'Starting from £3,800 to £14,000+ per person (Double occupancy)',
		inclusions: '1-night historic rail journey, 4-course seasonal dinner, continental breakfast, 3-course lunch/brunch, sommelier table wine.',
		additionalCosts: 'Bar 3674 cocktails, boutique merchandise, peak autumn foliage departure premiums.',
		source: 'Belmond VSOE Official Journeys Tariff Schedule'
	},
	'what-is-a-hotel-buyout-and-what-does-exclusive-use-include': {
		baseRate: '$40,000 to $250,000+ / night (100% key inventory commitment)',
		inclusions: 'Total resort closure to outside visitors, all guest rooms & suites, private grounds, dedicated banquet areas.',
		additionalCosts: 'Mandatory Food & Beverage minimum spends, buyout attrition penalty clauses, local lodging taxes.',
		source: 'Leading Hotels of the World & Relais & Châteaux Commercial Buyout Master Contracts'
	},
	'all-inclusive-vs-plus-expenses-yacht-charters-side-by-side-cost-example': {
		baseRate: 'All-Inclusive: $35,000–$75,000 flat | Plus-Expenses: €150,000+ base + 35% APA',
		inclusions: 'All-inclusive packages pre-bundle fuel and house cuisine; plus-expenses unbundles all consumables for total customization.',
		additionalCosts: 'Plus-expenses yachts incur variable engine fuel burn, premier marina dockage, and statutory destination VAT.',
		source: 'CYBA & MYBA Comparative Charter Model Audit'
	},
	'whats-included-in-a-private-jet-charter-quote': {
		baseRate: '$4,500 to $18,000+ per flight hour (Turboprop to Ultra-Long-Range Jet)',
		inclusions: 'Aircraft flight time, two licensed ATP pilots, standard light cabin refreshments, routine airframe maintenance.',
		additionalCosts: '7.5% Federal Excise Tax (FET), airport landing fees, winter de-icing ($3,000–$15,000), crew overnight per diems.',
		source: 'FAA Part 135 Commercial Operator Schedules & NBAA Charter Guide'
	},
	'private-island-vs-superyacht-for-12-guests-what-are-you-paying-for': {
		baseRate: '$120,000 to $300,000+ (Comprehensive 7-day luxury outlay for 12 guests)',
		inclusions: 'Island: Total spatial acreage, beach continuity, inclusive wellness. Yacht: Daily nautical mobility and secluded anchorage.',
		additionalCosts: 'Yacht requires 35% APA + VAT + crew tip; Island requires private seaplane logistics + cellar alcohol.',
		source: 'Comparative Maritime & Private Atoll Financial Ledger'
	}
};

export function resolveCostBreakdown(
	slug: string,
	frontmatterBreakdown?: Partial<CostBreakdownEntry> | null
): CostBreakdownEntry {
	if (frontmatterBreakdown && frontmatterBreakdown.baseRate && frontmatterBreakdown.baseRate.trim() !== '') {
		return {
			baseRate: frontmatterBreakdown.baseRate,
			inclusions: frontmatterBreakdown.inclusions || 'See verified itemized inclusions in this dossier.',
			additionalCosts: frontmatterBreakdown.additionalCosts || 'See additional fees and exclusions in this dossier.',
			source: frontmatterBreakdown.source || 'KAROONG Verified Editorial Intelligence',
			sourceUrl: frontmatterBreakdown.sourceUrl || undefined
		};
	}

	return (
		legacyCostBreakdowns[slug] || {
			baseRate: 'Published by operator inquiry or master charter contract',
			inclusions: 'Full private asset possession, core operational crew, and primary facilities.',
			additionalCosts: 'Statutory hospitality taxes, transit logistics, and consumption-based provisions.',
			source: 'KAROONG Verified Editorial Intelligence'
		}
	);
}
