/**
 * Brands and models sold in India, for the dealer's add-vehicle form. Rental fleets keep
 * vehicles for years, so recent discontinued models stay in. A dealer whose vehicle is
 * missing picks "Other" and types it.
 */
export type VehicleKind = "scooter" | "bike" | "car";

type Catalog = Record<string, readonly string[]>;

const SCOOTERS: Catalog = {
  Honda: ["Activa 6G", "Activa 125", "Activa 5G", "Activa 4G", "Activa e", "QC1", "Dio", "Dio 125", "Grazia 125", "Aviator", "Cliq"],
  TVS: ["Jupiter", "Jupiter 125", "Ntorq 125", "Zest 110", "Scooty Pep Plus", "Pep Plus", "iQube", "Wego", "Streak"],
  Suzuki: ["Access 125", "Burgman Street 125", "Avenis 125", "Let's", "Swish 125", "e-Access"],
  Yamaha: ["Fascino 125", "RayZR 125", "RayZR Street Rally", "Aerox 155", "Alpha", "Cygnus Ray-ZR"],
  Hero: ["Pleasure Plus", "Maestro Edge 110", "Maestro Edge 125", "Destini 125", "Xoom 110", "Xoom 125", "Xoom 160"],
  "Hero Electric": ["Optima", "Photon", "Flash", "NYX", "Atria"],
  Vida: ["V1 Plus", "V1 Pro", "V2 Lite", "V2 Plus", "V2 Pro"],
  "Ola Electric": ["S1 Air", "S1 X", "S1 X Plus", "S1 Pro", "S1 Pro Plus"],
  Ather: ["450S", "450X", "450 Apex", "Rizta"],
  "Bajaj Chetak": ["Chetak 2901", "Chetak 3201", "Chetak 3501", "Chetak Urbane", "Chetak Premium"],
  Vespa: ["VXL 125", "SXL 125", "VXL 150", "SXL 150", "ZX 125", "Elegante"],
  Aprilia: ["SR 125", "SR 160", "Storm 125", "SXR 125", "SXR 160"],
  Okinawa: ["Praise Pro", "iPraise Plus", "Ridge Plus", "Okhi-90", "Lite", "R30"],
  Ampere: ["Magnus EX", "Magnus Neo", "Primus", "Reo", "Zeal"],
  "Okaya EV": ["Faast F2B", "Faast F3", "Freedum", "Motofaast"],
  "River": ["Indie"],
  "Simple Energy": ["One", "Dot One"],
  Kinetic: ["E-Luna", "Zing"],
  "BGauss": ["C12i", "D15", "RUV350"],
};

const BIKES: Catalog = {
  Hero: [
    "Splendor Plus", "Super Splendor", "Splendor Plus Xtec", "HF Deluxe", "HF 100", "Passion Plus",
    "Passion Xtec", "Glamour", "Glamour Xtec", "Xtreme 125R", "Xtreme 160R", "Xtreme 160R 4V",
    "Xpulse 200 4V", "Xpulse 210", "Xoom 160", "Mavrick 440", "Karizma XMR",
  ],
  Honda: [
    "Shine 100", "Shine 125", "SP 125", "SP 160", "Livo", "Unicorn", "Hornet 2.0", "CB200X",
    "CB300F", "CB300R", "CB350", "H'ness CB350", "CB350RS", "NX200", "NX500", "Dream Yuga",
  ],
  Bajaj: [
    "Platina 100", "Platina 110", "CT 100", "CT 110X", "Pulsar 125", "Pulsar 150", "Pulsar N125",
    "Pulsar N150", "Pulsar N160", "Pulsar NS125", "Pulsar NS160", "Pulsar NS200", "Pulsar NS400Z",
    "Pulsar 220F", "Pulsar RS200", "Avenger Street 160", "Avenger Cruise 220", "Dominar 250",
    "Dominar 400", "Freedom 125",
  ],
  TVS: [
    "Sport", "Radeon", "Star City Plus", "Raider 125", "Apache RTR 160", "Apache RTR 160 4V",
    "Apache RTR 180", "Apache RTR 200 4V", "Apache RTR 310", "Apache RR 310", "Ronin", "XL100",
  ],
  "Royal Enfield": [
    "Classic 350", "Bullet 350", "Hunter 350", "Meteor 350", "Goan Classic 350", "Himalayan 450",
    "Himalayan 411", "Scram 411", "Scram 440", "Guerrilla 450", "Interceptor 650",
    "Continental GT 650", "Super Meteor 650", "Shotgun 650", "Bear 650", "Thunderbird 350X",
    "Electra 350",
  ],
  Yamaha: ["FZ-S FI V3", "FZ-S FI V4", "FZ-X", "FZ 25", "FZS 25", "MT-15 V2", "R15 V4", "R15S", "R3", "MT-03", "Saluto"],
  Suzuki: ["Gixxer", "Gixxer SF", "Gixxer 250", "Gixxer SF 250", "V-Strom SX", "Hayate"],
  KTM: ["125 Duke", "200 Duke", "250 Duke", "390 Duke", "RC 125", "RC 200", "RC 390", "250 Adventure", "390 Adventure"],
  Jawa: ["Jawa 42", "Jawa 350", "Perak", "42 Bobber", "42 FJ"],
  Yezdi: ["Roadster", "Scrambler", "Adventure"],
  Husqvarna: ["Svartpilen 250", "Svartpilen 401", "Vitpilen 250"],
  "Harley-Davidson": ["X440", "Street 750", "Nightster"],
  Triumph: ["Speed 400", "Scrambler 400 X", "Trident 660", "Street Triple"],
  Kawasaki: ["Ninja 300", "Ninja 500", "Ninja 650", "Z650", "Z900", "Versys 650", "KLX 230"],
  "BMW Motorrad": ["G 310 R", "G 310 GS", "G 310 RR"],
  Benelli: ["Imperiale 400", "TRK 251", "Leoncino 500"],
  Keeway: ["K-Light 250V", "SR 125", "V302C"],
  "Revolt": ["RV400", "RV1", "RV1 Plus"],
  "Ultraviolette": ["F77", "F77 Mach 2"],
  "Oben": ["Rorr"],
  "Tork": ["Kratos R"],
};

const CARS: Catalog = {
  "Maruti Suzuki": [
    "Alto 800", "Alto K10", "S-Presso", "Celerio", "Wagon R", "Swift", "Dzire", "Baleno", "Ignis",
    "Fronx", "Brezza", "Ertiga", "XL6", "Ciaz", "Grand Vitara", "Jimny", "Invicto", "Eeco",
  ],
  Hyundai: ["Grand i10 Nios", "i20", "i20 N Line", "Aura", "Exter", "Venue", "Verna", "Creta", "Alcazar", "Tucson", "Ioniq 5", "Santro", "Xcent"],
  Tata: ["Tiago", "Tiago EV", "Tigor", "Tigor EV", "Altroz", "Punch", "Punch EV", "Nexon", "Nexon EV", "Curvv", "Curvv EV", "Harrier", "Safari", "Indica", "Indigo"],
  Mahindra: ["KUV100", "XUV 3XO", "XUV300", "Bolero", "Bolero Neo", "Scorpio Classic", "Scorpio N", "Thar", "Thar Roxx", "XUV700", "XUV400", "Marazzo", "BE 6", "XEV 9e"],
  Kia: ["Sonet", "Syros", "Seltos", "Carens", "Carnival", "EV6"],
  Toyota: ["Glanza", "Urban Cruiser Taisor", "Urban Cruiser Hyryder", "Rumion", "Innova Crysta", "Innova Hycross", "Fortuner", "Fortuner Legender", "Camry", "Hilux", "Etios", "Corolla Altis"],
  Honda: ["Amaze", "City", "City Hybrid", "Elevate", "Jazz", "WR-V"],
  Renault: ["Kwid", "Triber", "Kiger", "Duster"],
  Nissan: ["Magnite", "X-Trail", "Kicks", "Sunny"],
  Volkswagen: ["Polo", "Virtus", "Taigun", "Tiguan", "Vento"],
  Skoda: ["Kylaq", "Kushaq", "Slavia", "Kodiaq", "Superb", "Octavia", "Rapid"],
  MG: ["Comet EV", "Windsor EV", "Astor", "Hector", "Hector Plus", "ZS EV", "Gloster"],
  Citroen: ["C3", "eC3", "Basalt", "C3 Aircross", "C5 Aircross"],
  Jeep: ["Compass", "Meridian", "Wrangler"],
  Ford: ["Figo", "Aspire", "Freestyle", "EcoSport", "Endeavour"],
  BYD: ["Atto 3", "Seal", "eMAX 7"],
  "Mercedes-Benz": ["A-Class Limousine", "C-Class", "E-Class", "GLA", "GLC", "GLE"],
  BMW: ["2 Series Gran Coupe", "3 Series", "5 Series", "X1", "X3", "X5"],
  Audi: ["A4", "A6", "Q3", "Q5", "Q7"],
};

const BY_KIND: Record<VehicleKind, Catalog> = {
  scooter: SCOOTERS,
  bike: BIKES,
  car: CARS,
};

/** The "type it yourself" choice at the end of both lists. */
export const OTHER = "Other";

export function brandsFor(kind: string): string[] {
  const catalog = BY_KIND[kind as VehicleKind];
  return catalog ? Object.keys(catalog).sort((a, b) => a.localeCompare(b)) : [];
}

export function modelsFor(kind: string, brand: string): string[] {
  return [...(BY_KIND[kind as VehicleKind]?.[brand] ?? [])];
}
