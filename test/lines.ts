/** Everything people say in the street and at the end of a job, for the tests that judge the writing. */
import { tr, type Txt } from '../src/core/lang';
import { CLIENTS, TOURISTS } from '../src/game/cast';
import { AWAITED, BAIL, BLOCKED, CHANTS, COLLEAGUES, CURRAL_TALK, DODGED, EVENT_TALK, HAIL, HIT, HONKED, LOADING, RIVAL_LINES, SCRAPED, SERVED, SMASHED, SNAP, STREET } from '../src/game/chatter';
import { ARRIVALS, ENDINGS, MEDICINE, REMARKS } from '../src/game/farewells';
import { GOODS } from '../src/game/goods';
import { MOVES } from '../src/game/moves';

const texts = (o: unknown): Txt[] => (!o || typeof o !== 'object' ? [] : 'pt' in o && 'en' in o ? [o as Txt] : Object.values(o).flatMap(texts));

/** Chants are titles of toadas: those are as long as they are. */
const titles = texts(CHANTS);
export const STREET_LINES = texts([STREET, EVENT_TALK, CURRAL_TALK, DODGED, HONKED, SMASHED, HAIL, LOADING, AWAITED, SCRAPED, HIT, COLLEAGUES, BLOCKED, SERVED, SNAP, BAIL, RIVAL_LINES]).filter((l) => !titles.includes(l));
export const LAST_WORDS = texts([ENDINGS, MEDICINE, ARRIVALS, REMARKS, [...CLIENTS, ...TOURISTS].map((l) => l.bye), [...GOODS, ...MOVES].map((g) => [g.bye, g.sorry])]);

/** A line as it reaches the ear, in both languages, with the longest names there are. */
export const heard = (l: Txt, sex: 'm' | 'f') => [l.pt, l.en].map((s) => tr(s, { boi: 'Caprichoso', cor: 'vermelho', turma: 'os Kaçauerés' }, sex));
