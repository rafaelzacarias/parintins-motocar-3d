/**
 * Named shops in ordinary buildings. The city already has a shop near each of these points: it only gets a new board, so
 * adding one here never moves a house, a pole or a stop. Landmarks with a building of their own live in PLACE_SEEDS.
 */
import type { SignDef } from './buildings/art';
import type { PlaceKind } from './layout';

export interface ShopSeed {
  /** What goods (src/game/goods.ts) call it. */
  id: string;
  /** On the map and in job offers. */
  name: string;
  /** Its badge on the map; somewhere to eat by default. */
  kind?: PlaceKind;
  /** The generated shop nearest to this point takes the name. */
  x: number;
  z: number;
  /** Its board, painted on the same atlas as everybody else's. */
  sign: SignDef;
}

export const SHOPS: ShopSeed[] = [
  { id: 'banca', name: 'Banca da Pacovã', x: -7, z: 53, sign: ['BANCA DA', 'PACOVÃ', 'uma banana, duas refeições', 'banana', 'banana', 0, '#ffd43a', '#1f6b2c', '#fff3b8', '#1f7a3a', 1] },
  { id: 'bodozeiro', name: 'Peixaria Bodó Vivo', x: 332, z: 110, sign: ['PEIXARIA', 'BODÓ VIVO', 'feio por fora, caldeirada por dentro', 'fish', 'basin', 0, '#0f6f78', '#ffe9b0', '#06363b', '#ffb11f', 0] },
  { id: 'flau', name: 'Flau da Dona Cotinha', x: -62, z: 407, sign: ['FLAU DA', 'DONA COTINHA', 'flal, din-din, sacolé: derrete igual', 'icepop', 'cooler', 1, '#ff8fc0', '#ffffff', '#a3185f', '#7a1f8a', 2] },
  { id: 'piracuizeira', name: 'Bolinho Só Mais Um', x: -62, z: 251, sign: ['BOLINHO DE PIRACUÍ', 'SÓ MAIS UM', 'ninguém nunca parou no primeiro', 'fritters', 'fryer', 0, '#b8301c', '#ffe9b0', '#5a0f08', '#ffc21c', 0] },
  { id: 'cafe', name: 'Café Tucumã Acordado', x: 114, z: 270, sign: ['CAFÉ REGIONAL', 'TUCUMÃ ACORDADO', 'x-caboquinho a partir das 5 h', 'cup', 'bar', 0, '#ff9a1c', '#4a1f0a', '#ffd896', '#4a1f0a', 2] },
  { id: 'costura', name: 'Ateliê Agulha Apressada', kind: 'shop', x: -436, z: 464, sign: ['ATELIÊ', 'AGULHA APRESSADA', 'pronto pra ontem, só falta o zíper', 'scissors', 'clothes', 2, '#6d1f8f', '#ffe14a', '#2f0a42', '#28c4c0', 2] },
  { id: 'chiado', name: 'Eletrônica Chiado Bom', kind: 'shop', x: 388, z: 501, sign: ['ELETRÔNICA', 'CHIADO BOM', 'se tá chiando, tá funcionando', 'bolt', 'appliance', 3, '#0f8f94', '#ffffff', '#064f55', '#ffd23c', 3] },
  { id: 'goela', name: 'Distribuidora Goela Seca', kind: 'shop', x: 159, z: 257, sign: ['DISTRIBUIDORA', 'GOELA SECA', 'água, cerveja e conselho de graça', 'bottle', 'drinks', 0, '#ffd21c', '#0b4f9c', '#fff3c4', '#d7241a', 1] },
];
