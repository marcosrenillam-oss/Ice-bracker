// Everything you can put in your own little house: Kenney Furniture Kit pieces (CC0), wallpapers and floors.
// `rug` pieces lie flat on the floor and can sit under other furniture; everything else takes up its cells.
export const FURN_CATS = [
  { id: 'rest', name: 'Dormir' }, { id: 'sit', name: 'Salón' }, { id: 'table', name: 'Mesas' }, { id: 'store', name: 'Muebles' },
  { id: 'deco', name: 'Deco' }, { id: 'light', name: 'Luces' }, { id: 'rug', name: 'Alfombras' }, { id: 'kitchen', name: 'Cocina' }, { id: 'bath', name: 'Baño' },
];
export const FURNITURE = [
  { id: 'bedSingle', name: 'Cama individual', cat: 'rest', price: 60 },
  { id: 'bedDouble', name: 'Cama doble', cat: 'rest', price: 110 },
  { id: 'bedBunk', name: 'Litera', cat: 'rest', price: 130 },
  { id: 'cabinetBedDrawer', name: 'Mesilla', cat: 'rest', price: 30 },
  { id: 'pillowBlue', name: 'Cojín azul', cat: 'rest', price: 10, s: 1.4 },
  { id: 'pillow', name: 'Cojín', cat: 'rest', price: 10, s: 1.4 },
  { id: 'loungeSofa', name: 'Sofá', cat: 'sit', price: 80 },
  { id: 'loungeSofaLong', name: 'Sofá largo', cat: 'sit', price: 120 },
  { id: 'loungeSofaCorner', name: 'Sofá rinconera', cat: 'sit', price: 150 },
  { id: 'loungeChair', name: 'Butaca', cat: 'sit', price: 45 },
  { id: 'loungeChairRelax', name: 'Butaca relax', cat: 'sit', price: 70 },
  { id: 'loungeDesignChair', name: 'Sillón de diseño', cat: 'sit', price: 90 },
  { id: 'loungeSofaOttoman', name: 'Puf', cat: 'sit', price: 25 },
  { id: 'benchCushion', name: 'Banco con cojín', cat: 'sit', price: 35 },
  { id: 'chairCushion', name: 'Silla', cat: 'table', price: 20 },
  { id: 'chairRounded', name: 'Silla redonda', cat: 'table', price: 25 },
  { id: 'table', name: 'Mesa', cat: 'table', price: 50 },
  { id: 'tableCloth', name: 'Mesa con mantel', cat: 'table', price: 60 },
  { id: 'tableRound', name: 'Mesa redonda', cat: 'table', price: 55 },
  { id: 'tableCoffee', name: 'Mesa baja', cat: 'table', price: 40 },
  { id: 'tableCoffeeGlass', name: 'Mesa de cristal', cat: 'table', price: 65 },
  { id: 'desk', name: 'Escritorio', cat: 'table', price: 60 },
  { id: 'chairDesk', name: 'Silla de escritorio', cat: 'table', price: 35 },
  { id: 'bookcaseOpen', name: 'Estantería', cat: 'store', price: 55 },
  { id: 'bookcaseClosedWide', name: 'Armario', cat: 'store', price: 80 },
  { id: 'bookcaseOpenLow', name: 'Estante bajo', cat: 'store', price: 35 },
  { id: 'sideTableDrawers', name: 'Cómoda', cat: 'store', price: 45 },
  { id: 'cabinetTelevision', name: 'Mueble de tele', cat: 'store', price: 45 },
  { id: 'televisionModern', name: 'Tele plana', cat: 'deco', price: 120 },
  { id: 'televisionVintage', name: 'Tele retro', cat: 'deco', price: 70 },
  { id: 'radio', name: 'Radio', cat: 'deco', price: 30, s: 1.4 },
  { id: 'speaker', name: 'Altavoz', cat: 'deco', price: 40 },
  { id: 'pottedPlant', name: 'Planta grande', cat: 'deco', price: 30 },
  { id: 'plantSmall1', name: 'Plantita', cat: 'deco', price: 12, s: 1.5 },
  { id: 'plantSmall3', name: 'Cactus', cat: 'deco', price: 12, s: 1.5 },
  { id: 'coatRackStanding', name: 'Perchero', cat: 'deco', price: 25 },
  { id: 'bear', name: 'Osito', cat: 'deco', price: 18, s: 1.2 },
  { id: 'books', name: 'Libros', cat: 'deco', price: 8, s: 1.6 },
  { id: 'cardboardBoxOpen', name: 'Caja de mudanza', cat: 'deco', price: 5 },
  { id: 'trashcan', name: 'Papelera', cat: 'deco', price: 10 },
  { id: 'lampRoundFloor', name: 'Lámpara de pie', cat: 'light', price: 35, glow: 1.0 },
  { id: 'lampSquareFloor', name: 'Lámpara cuadrada', cat: 'light', price: 35, glow: 1.0 },
  { id: 'lampRoundTable', name: 'Lamparita', cat: 'light', price: 20, glow: 0.4, s: 1.4 },
  { id: 'rugDoormat', name: 'Felpudo', cat: 'rug', price: 8, rug: true },
  { id: 'rugRound', name: 'Alfombra redonda', cat: 'rug', price: 35, rug: true },
  { id: 'rugSquare', name: 'Alfombra cuadrada', cat: 'rug', price: 35, rug: true },
  { id: 'rugRectangle', name: 'Alfombra', cat: 'rug', price: 40, rug: true },
  { id: 'rugRounded', name: 'Alfombra suave', cat: 'rug', price: 45, rug: true },
  { id: 'kitchenFridge', name: 'Nevera', cat: 'kitchen', price: 90 },
  { id: 'kitchenStove', name: 'Fogón', cat: 'kitchen', price: 70 },
  { id: 'kitchenSink', name: 'Fregadero', cat: 'kitchen', price: 60 },
  { id: 'kitchenCabinet', name: 'Armario de cocina', cat: 'kitchen', price: 40 },
  { id: 'kitchenBar', name: 'Barra', cat: 'kitchen', price: 50 },
  { id: 'stoolBar', name: 'Taburete', cat: 'kitchen', price: 18 },
  { id: 'kitchenCoffeeMachine', name: 'Cafetera', cat: 'kitchen', price: 30, s: 1.4 },
  { id: 'bathtub', name: 'Bañera', cat: 'bath', price: 120 },
  { id: 'toilet', name: 'Váter', cat: 'bath', price: 50 },
  { id: 'bathroomSink', name: 'Lavabo', cat: 'bath', price: 45 },
  { id: 'washer', name: 'Lavadora', cat: 'bath', price: 80 },
];
export const furnById = (id) => FURNITURE.find((f) => f.id === id);

export const HOUSE_WALLS = [
  { id: 'cream', name: 'Crema', color: '#F6EBD8', price: 0 },
  { id: 'mint', name: 'Menta', color: '#CDEFE3', price: 0 },
  { id: 'peach', name: 'Melocotón', color: '#FAD9C1', price: 40 },
  { id: 'sky', name: 'Cielo', color: '#D6E9FB', price: 40 },
  { id: 'lilac', name: 'Lila', color: '#E3D6F5', price: 40 },
  { id: 'stripes', name: 'Rayas', color: '#F6EBD8', price: 60, pattern: 'stripes', ink: '#E8B4A0' },
  { id: 'dots', name: 'Lunares', color: '#FBE3E8', price: 60, pattern: 'dots', ink: '#F29BB0' },
  { id: 'seigaiha', name: 'Olas', color: '#E6EEF4', price: 80, pattern: 'waves', ink: '#7FA6C4' },
  { id: 'wood', name: 'Madera', color: '#D9B48A', price: 70, pattern: 'wood' },
  { id: 'night', name: 'Noche', color: '#2E3D5C', price: 80, pattern: 'stars', ink: '#FFE08A' },
];
export const HOUSE_FLOORS = [
  { id: 'oak', name: 'Roble', color: '#C98B55', price: 0, pattern: 'wood' },
  { id: 'light', name: 'Haya clara', color: '#E3C08E', price: 0, pattern: 'wood' },
  { id: 'dark', name: 'Nogal', color: '#7A4E2B', price: 60, pattern: 'wood' },
  { id: 'tatami', name: 'Tatami', color: '#C9C27A', price: 90, pattern: 'tatami' },
  { id: 'tiles', name: 'Baldosas', color: '#DDE7EA', price: 60, pattern: 'checker', ink: '#C3D2D7' },
  { id: 'checker', name: 'Ajedrez', color: '#F4F1E8', price: 70, pattern: 'checker', ink: '#3A3F44' },
  { id: 'carpet', name: 'Moqueta', color: '#B7C8E6', price: 50, pattern: 'carpet' },
  { id: 'sakura', name: 'Moqueta rosa', color: '#F6C9D4', price: 50, pattern: 'carpet' },
];
export const wallById = (id) => HOUSE_WALLS.find((w) => w.id === id) || HOUSE_WALLS[0];
export const floorById = (id) => HOUSE_FLOORS.find((w) => w.id === id) || HOUSE_FLOORS[0];

// a house to start with: a bed, a rug, a plant and a lamp (cells are 0.5 m; the room is 10 x 7 cells)
export function starterHouse(i) {
  return {
    wall: i ? 'mint' : 'cream', floor: i ? 'light' : 'oak', walls: [i ? 'mint' : 'cream'], floors: [i ? 'light' : 'oak'],
    items: [
      { f: 'bedSingle', x: 0, z: 0, r: 0 }, { f: 'rugRound', x: 4, z: 2, r: 0 }, { f: 'pottedPlant', x: 9, z: 0, r: 0 },
      { f: 'lampRoundFloor', x: 4, z: 0, r: 0 }, { f: i ? 'loungeChair' : 'loungeSofaOttoman', x: 6, z: 3, r: 1 },
    ],
    box: [],
  };
}
