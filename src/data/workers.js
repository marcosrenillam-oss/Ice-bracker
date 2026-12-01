// Worker roles. Output rates are per minute at productivity 1.0.
export const JOBS = {
  miner:       { out: { common_ice: 7, pure_ice: 0.6 }, color: 0xe07a26 },
  driller:     { out: { pure_ice: 2.2, mineral: 1.6 }, requires: { workshop: 2 }, color: 0xf0b030 },
  transporter: { boost: 'haul', value: 0.25, color: 0x3fa0ff },   // +25% to miner/driller/explorer output each
  technician:  { boost: 'machines', value: 0.2, color: 0x5fd18a }, // +20% machine speed each
  explorer:    { finds: [['crystal_frag', 2, 5], ['fossil_frag', 1, 2], ['gold', 1, 1], ['ancient_ice', 2, 4], ['rare_crystal', 1, 1]], every: 150, color: 0xb07bff },
};
export const JOB_ORDER = ['miner', 'driller', 'transporter', 'technician', 'explorer'];

export const FIRST_NAMES = ['Aino', 'Bjorn', 'Clara', 'Dmitri', 'Elsa', 'Finn', 'Greta', 'Hugo', 'Inés', 'Jonas', 'Kaia', 'Lars', 'Mara', 'Nils', 'Olga', 'Pablo', 'Runa', 'Sven', 'Tove', 'Ulla', 'Víctor', 'Yara', 'Lucía', 'Mateo', 'Noa', 'Iker', 'Sofía', 'Leo'];
export const LAST_NAMES = ['Berg', 'Frost', 'Halvorsen', 'Ibarra', 'Kask', 'Lind', 'Moreno', 'Nyström', 'Olsen', 'Petrov', 'Ríos', 'Strand', 'Vidal', 'Wik', 'Aalto', 'Navarro'];
export const JACKETS = [0x2f5590, 0xb0402e, 0x3a8050, 0x6050b0, 0x9a7430, 0x2a78a8];
export const SKINS = [0xf1c9a5, 0xd9a47a, 0xa8714a, 0x7a4a2e, 0xffdfc4];

export const XP_PER_LEVEL = [0, 300, 900, 2000, 4000]; // seconds of work to unlock the next training
export const TRAIN_COST = [null, 400, 1200, 3500, 9000];
export const MAX_LEVEL = 5;
export const hireCost = (n) => Math.round(250 * Math.pow(1.55, n) / 10) * 10;
