import type { SongCredit } from '../core/contracts';
import { Rng } from '../core/rng';

export interface Recording extends SongCredit {
  url: string;
  bpm: number;
}

const song = (id: string, bpm: number, title: string, composer: string): Recording => ({
  url: new URL(`./radio/${id}.mp3`, import.meta.url).href, bpm, title, composer,
});

// Bumbá Rush's composition credits, not the singers on the original recordings.
const garantido = [
  song('garantido-perrecheologia', 96, 'Perrecheologia', 'Bruno Bulcão / Nazira Marques / Jaércio Curuatá / Alessandra Reis'),
  song('garantido-treme-terra', 97.996, 'Treme Terra', 'Domingos Barbugian / Gaspar Medeiros / Cíntia Mesquita'),
  song('garantido-vermelho', 90.356, 'Vermelho', 'Chico da Silva'),
  song('garantido-perreche-da-puraca', 96.002, 'Perreché da Puraca', 'Bruno Bulcão / Jaércio Curuatá'),
  song('garantido-deusa-das-aguas', 95.992, 'A Deusa das Águas', 'Rodrigo Barros / Naferson Cruz / Inaldo Medeiros / Fernando Feitoza'),
  song('garantido-kamara', 96.004, 'Kamara', 'Paulo Lindoso / Geandro Matos / Jorge Renato'),
  song('garantido-miscigenacao', 95.606, 'Miscigenação', 'Eneas Dias / Arisson Mendonça'),
  song('garantido-o-baia', 98.036, 'O-Baiá', 'Eneas Dias / Adriano Aguiar'),
  song('garantido-portal-do-encantamento', 97.002, 'Portal do Encantamento', 'João Kennedy / Gabriel Victor / Eneas Dias'),
  song('garantido-perrecheiro', 95.994, 'Perrecheiro', 'Bruno Bulcão / Jaércio Curuatá / Alessandra Reis'),
];
const caprichoso = [
  song('caprichoso-malu-dudu', 97.998, 'Málúù Dúdú', 'Adriano Aguiar / Tomaz Miranda / Gean Souza'),
  song('caprichoso-ate-o-tucupi', 97, 'Até o Tucupi de Amor', 'Saullo Vianna / Adriano Aguiar / Celso Sabino'),
  song('caprichoso-yurupari', 75, 'Yurupari', 'Ronaldo Barbosa / Ronaldo Barbosa Jr.'),
  song('caprichoso-rei-do-quilombo', 95.998, 'Rei do Quilombo', 'Uendel Pinheiro / Saullo Vianna / Adriano Aguiar'),
  song('caprichoso-brinquedo-que-canta', 96.994, 'Brinquedo Que Canta Seu Chão', 'Adriano Aguiar'),
  song('caprichoso-pode-avisar', 94.006, 'Pode Avisar!', 'Adriano Aguiar / Erick Nakanome'),
  song('caprichoso-tocaia', 97, 'Tocaia', 'Waltinho / Lindolfo Moreira / Felipe Sicsu / Adriano Aguiar'),
  song('caprichoso-trilha-do-curupira', 112.494, 'Trilha do Curupira', 'Ronaldo Barbosa / Ronaldo Barbosa Jr.'),
  song('caprichoso-viva-cultura-popular', 96.006, 'Viva a Cultura Popular!', 'Guto Kawakami / Geovane Bastos / Adriano Aguiar'),
  song('caprichoso-waia-tore', 112.494, 'Waiá-Toré', 'Ronaldo Barbosa Jr.'),
];

/** Change the order each round, keeping the two bois alternating across the wrap. */
export function* playlist(rng = new Rng(Date.now())): Generator<Recording, never> {
  const sides = rng.shuffle([garantido, caprichoso]);
  for (;;) {
    const [a, b] = sides.map((tracks) => rng.shuffle([...tracks]));
    for (let i = 0; i < a.length; i++) {
      yield a[i];
      yield b[i];
    }
  }
}
