/**
 * Everything people shout, mumble and complain about. Written in the way Parintins talks: "tu" with the verb of "você",
 * maninho, parente, leso, and never the name of the other ox. What clients say when a job is over: farewells.ts.
 * The driver may be a curumim or a cunhantã: words said to them come in both forms, "man{o|a}" (see core/lang.ts).
 */
import type { Team, TrafficKind } from '../core/contracts';
import type { Txt } from '../core/lang';
import type { AccessoryId, CargoKind } from '../vehicle/contracts';
import type { DriverLook } from '../vehicle/look';
import type { Moment } from './banter';
import type { Rule } from './deck';
import type { JobKind, Keep } from './types';

const T = (pt: string, en: string): Txt => ({ pt, en });

export const PAX = {
  board: [
    T('Bora, man{o|a}! Já tô atrasado!', "Let's go, {man|girl}! I'm already late!"),
    T('Pisa fundo que a toada já começou!', 'Floor it, the toada already started!'),
    T('Vai com emoção ou sem emoção? COM!', 'With thrills or without? WITH!'),
    T('Segura firme, galera!', 'Hold tight, everybody!'),
    T('Tem troco pra cem?', 'Got change for a hundred?'),
  ],
  thrill: [
    T('ÉGUA! Faz de novo!', 'WHOA! Do it again!'),
    T('Isso é motocar ou foguete?!', 'Is this a motocar or a rocket?!'),
    T('Chibata, man{o|a}!', 'Awesome, {man|girl}!'),
    T('Mamãe do céu, que curva linda!', 'Mother of heaven, what a corner!'),
    T('Meu chapéu! ...deixa, vai embora!', 'My hat! ...forget it, keep going!'),
  ],
  crash: [
    T('Tu é les{o|a}, é?!', 'Are you nuts?!'),
    T('Olha a parede, criatura!', 'Watch the wall, you creature!'),
    T('Isso vai sair da gorjeta!', "That's coming out of your tip!"),
    T('Eu tenho filho pra criar!', 'I have kids to raise!'),
  ],
  slow: [
    T('De bicicleta eu já tinha chegado...', "I'd be there by now on a bike..."),
    T('Tá passeando, é?', 'Are we sightseeing?'),
    T('O tempo tá correndo, man{o|a}!', "Clock's ticking, {man|girl}!"),
  ],
  happy: [
    T('Melhor corrida da ilha!', 'Best ride on the island!'),
    T('Pode ficar com o troco!', 'Keep the change!'),
    T('Vou contar pra todo mundo de ti!', "I'll tell everyone about you!"),
  ],
  sad: [
    T('Na próxima eu vou a pé.', "Next time I'll walk."),
    T('Preciso de um chá de camomila...', 'I need some chamomile tea...'),
  ],
  tourist: [
    T('Olha! Um boto! ...não, é uma sacola.', "Look! A dolphin! ...no, it's a bag."),
    T('É verdade que aqui a cidade é metade vermelha, metade azul?', "Is it true the town is half red, half blue?"),
    T('Que calor é esse, meu Deus?', 'Good lord, is it always this hot?'),
    T('Para, para! Preciso de foto!', 'Stop, stop! I need a photo!'),
    T('O que é tacacá? Parece sopa elétrica.', 'What is tacacá? It tastes like electric soup.'),
  ],
  rivalSide: [
    T('Passa rápido que aqui é território do contrário!', "Hurry, this is the other side's turf!"),
  ],
};

/** What people cannot help saying about whoever is driving, as they climb aboard. */
const REMARKS: { on(l: DriverLook): boolean; text: Txt }[] = [
  { on: (l) => l.hat === 'nada' && l.hair !== 'careca', text: T('Cadê o capacete, {curumim|cunhantã}? ...Bonito o cabelo.', 'Where is your helmet, kid? ...Nice hair, though.') },
  { on: (l) => l.hat === 'palha', text: T('Esse chapéu faz sombra pra nós dois!', "That hat's got shade for the two of us!") },
  { on: (l) => l.hat === 'bone', text: T('Segura o boné, que eu quero emoção!', 'Hold on to your cap, I want thrills!') },
  { on: (l) => l.hat === 'faixa', text: T('De faixa na testa e tudo? Tu é da galera!', 'Headband and all? You are one of us!') },
  { on: (l) => l.dye === 'boi' && l.hair !== 'careca', text: T('Pintou o cabelo da cor do boi! Isso que é fé.', 'You dyed your hair for the ox! Now that is faith.') },
  { on: (l) => l.dye === 'acai' && l.hair !== 'careca', text: T('Esse cabelo é tinta ou é açaí?', 'Is that hair dye or açaí?') },
  { on: (l) => l.hair === 'black' && l.hat !== 'capacete', text: T('Que black lindo! Não deixa o vento levar.', 'Gorgeous afro! Do not let the wind take it.') },
  { on: (l) => l.hair === 'careca' && l.hat === 'nada', text: T('Passou protetor nessa careca?', 'Did you put sunscreen on that head?') },
  { on: (l) => l.top === 'pesca', text: T('{Pescador|Pescadora} e motocarreir{o|a}? Então tu mente em dobro.', 'You fish and you drive? Twice the tall tales, then.') },
  { on: (l) => l.top === 'regata', text: T('Tacacá cura tudo mesmo. Curou até meu sogro.', 'Tacacá really does cure everything. It cured my father-in-law.') },
  { on: (l) => l.top === 'florida', text: T('Camisa de turista, guidão de quem nasceu aqui!', 'Dressed like a tourist, drives like a local!') },
  { on: (l) => l.top === 'camiseta', text: T('Égua digo eu, olhando esse trânsito!', 'Égua is right, just look at this traffic!') },
  { on: (l) => l.top === 'colete', text: T('Zero-treze? É o número da minha sorte!', 'Zero-thirteen? That is my lucky number!') },
];
export const remarks = (l: DriverLook) => REMARKS.filter((r) => r.on(l)).map((r) => r.text);

export const DELIVERY = {
  gas: {
    good: [T('Bem na hora do feijão! Deus te pague.', 'Just in time for the beans! God bless you.'), T('Nem amassou! Café?', 'Not even a dent! Coffee?')],
    bad: [T('Esse botijão veio rolando, foi?', 'Did this canister roll here by itself?')],
  },
  express: {
    good: [T('Já?! Eu nem desliguei o telefone!', "Already?! I hadn't even hung up!"), T('Tu voa, é?', 'Do you fly or what?')],
    bad: [T('Encomendei pra ontem...', 'I needed this yesterday...')],
  },
  feira: {
    good: [T('Chegou o almoço! Entra, tem café.', 'Lunch is here! Come in, there is coffee.')],
    bad: [T('A feira veio andando, foi?', 'Did the groceries walk here?')],
  },
  bebida: {
    good: [T('Chegou o que beber! Entra, que aqui tem sombra.', 'Something to drink! Come in, there is shade in here.')],
    bad: [T('Isso aí chegou mais leve do que saiu.', 'That got here lighter than it left.')],
  },
  fish: {
    good: [T('Tá pulando ainda! Fresquinho!', "It's still jumping! So fresh!"), T('Esse vai direto pra brasa.', 'This goes straight on the coals.')],
    bad: [T('Esse peixe já se aposentou.', 'This fish has already retired.')],
  },
  ice: {
    good: [T('Gelo de verdade! Salvou a cerveja.', 'Actual ice! You saved the beer.')],
    bad: [T('Pedi gelo e veio um balde de água.', 'I ordered ice and got a bucket of water.')],
  },
  lanche: {
    good: [T('Cheirou longe! Senta e come também.', 'I smelled it a mile off! Sit and have some.')],
    bad: [T('Isso já foi comida um dia.', 'This was food once.')],
  },
  acai: {
    good: [T('Grosso, roxo e cheio! Do jeito certo.', 'Thick, purple and full! Just right.')],
    bad: [T('Tem mais açaí na rua que no paneiro!', "There's more açaí on the road than in the basket!")],
  },
  move: {
    good: [T('Até a geladeira gostou da viagem!', 'Even the fridge enjoyed the ride!')],
    bad: [T('Faltou coisa aí, ou fui eu que imaginei?', 'Is something missing, or did I imagine owning it?')],
  },
  float: {
    good: [T('Inteirinha! A arena vai tremer!', 'Not a feather missing! The arena will shake!')],
    bad: [T('Vamos precisar de muita cola...', "We're going to need a lot of glue...")],
  },
};

export const NEWS = {
  great: [
    T('MOTOCAR VOA BAIXO E CIDADE APLAUDE', 'MOTOCAR FLIES LOW, TOWN APPLAUDS'),
    T('PREFEITO QUER SELFIE COM MOTOCARREIR{O|A}', 'MAYOR WANTS SELFIE WITH MOTOCAR DRIVER'),
    T('ENTREGA TÃO RÁPIDA QUE CHEGOU ANTES DO PEDIDO', 'DELIVERY SO FAST IT BEAT THE ORDER'),
    T('DA BAIXA À FRANCESA EM MENOS DE UMA TOADA', 'FROM BAIXA TO FRANCESA IN LESS THAN ONE SONG'),
    T('QUATRO CUIAS DE TACACÁ, SEIS CURVAS E NEM UMA GOTA NO CHÃO', 'FOUR BOWLS OF TACACÁ, SIX TURNS, NOT A DROP SPILLED'),
    T('“DIRIGE BEM DEMAIS”, ADMITE TONHO COM O MICROFONE ABERTO', '“WHAT A DRIVER,” ADMITS TONHO ON A HOT MIC'),
    T('FREGUESA DÁ CINCO ESTRELAS E MAIS DUAS DE CROCHÊ', 'CUSTOMER GIVES FIVE STARS, CROCHETS TWO MORE'),
    T('MOTOCAR GANHA TOADA PRÓPRIA; BUZINA PUXA O REFRÃO', 'MOTOCAR GETS ITS OWN TOADA; HORN LEADS THE CHORUS'),
    T('DÚZIA DE OVOS CHEGA INTACTA AO ANINGA; PERÍCIA INVESTIGA', 'DOZEN EGGS REACH ANINGA INTACT; EXPERTS INVESTIGATE'),
    T('AS DUAS GALERAS CONCORDAM: NOTA DEZ PRO MOTOCAR', 'BOTH SIDES AGREE: A PERFECT TEN FOR THE MOTOCAR'),
    T('MUDANÇA TERMINA SEM ACORDAR O DONO DA REDE', 'HOUSE MOVE OVER, OWNER STILL ASLEEP IN HAMMOCK'),
    T('MOTOCAR BATE GRUPO DA FAMÍLIA NA ENTREGA DE FOFOCA', 'MOTOCAR BEATS FAMILY GROUP CHAT TO THE LATEST GOSSIP'),
    T('GELO CHEGA ANTES DA SEDE NO CANTAGALO', 'ICE BEATS THIRST TO CANTAGALO BEACH'),
    T('SEU ZECA TROCA CALENDÁRIO DA OFICINA POR FOTO DO MOTOCAR', 'ZECA SWAPS GARAGE CALENDAR FOR MOTOCAR PHOTO'),
    T('BOTIJÃO CHEGA A TEMPO DE SALVAR O ALMOÇO DE DOMINGO', 'GAS CANISTER ARRIVES JUST IN TIME TO SAVE SUNDAY LUNCH'),
    T('TURISTA PERDE VOO DE PROPÓSITO SÓ PRA VOLTAR DE MOTOCAR', 'TOURIST MISSES FLIGHT ON PURPOSE FOR ANOTHER MOTOCAR RIDE'),
    T('X-CABOQUINHO CHEGA QUENTE; QUEIJO ESTICA ATÉ A ESQUINA', 'X-CABOQUINHO ARRIVES HOT; CHEESE STRETCHES ROUND THE CORNER'),
    T('FEIRANTE OUVE BUZINA E JÁ SEPARA A GORJETA', 'MARKET VENDOR HEARS HORN, GETS TIP READY'),
    T('ALEGORIA CHEGA AO BUMBÓDROMO SEM PERDER UMA PENA', 'FLOAT REACHES THE BUMBÓDROMO WITHOUT LOSING A FEATHER'),
    T('VOVÔ VÊ {NETO|NETA} NA CAPA E COMPRA A BANCA INTEIRA', 'GRANDPA SEES {GRANDSON|GRANDDAUGHTER} ON FRONT PAGE, BUYS NEWSSTAND'),
  ],
  // An odd count lets every headline reach both the morning card and the paper on a streak of ordinary days.
  ok: [
    T('TURISTA DIZ QUE TORCE PROS DOIS BOIS; MESA FICA EM SILÊNCIO', 'TOURIST SAYS “I CHEER FOR BOTH OXEN”; TABLE FALLS SILENT'),
    T('CADEIRAS NA CALÇADA: ABERTO O PLANTÃO DA FOFOCA', 'CHAIRS OUT ON THE PAVEMENT: GOSSIP DESK OPEN FOR BUSINESS'),
    T('BOTO É VISTO NO PORTO USANDO CHAPÉU', 'DOLPHIN SPOTTED AT PORT WEARING A HAT'),
    T('BODÓ FOGE DA BACIA E PEDE CARONA', 'BODÓ ESCAPES BASIN, HITCHES A RIDE'),
    T('FLAU, FLAL OU DIN-DIN? DEBATE NA PRAÇA', 'FLAU, FLAL OR DIN-DIN? DEBATE IN THE SQUARE'),
    T('VIZINHO TOCA “PERRECHEIRO” 40 VEZES; RUA JÁ SABE DE COR', 'NEIGHBOUR PLAYS “PERRECHEIRO” 40 TIMES; STREET KNOWS IT BY HEART'),
    T('CURUPIRA OUVE “TRILHA DO CURUPIRA” E SAI ASSOVIANDO', 'CURUPIRA HEARS “TRILHA DO CURUPIRA” AND WALKS OFF WHISTLING'),
    T('FILA DÁ A VOLTA NO MERCADO; NINGUÉM SABE PRA QUÊ', 'QUEUE WRAPS ROUND MARKET; NOBODY KNOWS WHAT FOR'),
    T('CHOVE DE UM LADO DA RUA; DO OUTRO, ROUPA JÁ SECOU', 'RAIN ON ONE SIDE OF STREET, LAUNDRY ALREADY DRY ON THE OTHER'),
    T('PAPAGAIO IMITA SOM DO PIX; FEIRANTE CONFERE EXTRATO', 'PARROT MIMICS PAYMENT PING; VENDOR CHECKS BANK BALANCE'),
    T('CASAL DE BOIS DIFERENTES PINTA CASA DE BRANCO', 'COUPLE BACKING RIVAL OXEN PAINTS HOUSE WHITE'),
    T('NO MACURANY, PEIXE CRESCE A CADA ENTREVISTA DO PESCADOR', 'MACURANY FISH GETS BIGGER WITH EVERY INTERVIEW'),
    T('BARCO APITA NA CURVA; MEIA ILHA VAI BUSCAR PARENTE', 'BOAT WHISTLES ROUND THE BEND; HALF THE ISLAND GOES TO MEET FAMILY'),
    T('GARÇOM PERGUNTA “COM FARINHA?” E OFENDE MESA INTEIRA', '“WANT CASSAVA FLOUR WITH THAT?” WAITER OFFENDS ENTIRE TABLE'),
    T('JOGO NA BAIXA ACABA MAIS CEDO; MÃE DO DONO DA BOLA CHAMOU', 'BAIXA MATCH ENDS EARLY; MUM CALLS HOME THE KID WHO OWNS THE BALL'),
    T('CURRAL ANUNCIA A ÚLTIMA TOADA PELA QUARTA VEZ', 'REHEARSAL HALL ANNOUNCES LAST SONG FOR FOURTH TIME'),
    T('ÚNICA SOMBRA DA PRAÇA MUDA DE BANCO E LEVA SEIS PESSOAS', 'ONLY SHADE IN SQUARE MOVES ONE BENCH OVER; SIX PEOPLE FOLLOW'),
    T('LANCHA “JÁ TÔ CHEGANDO” AINDA TÁ EM MAUÉS', 'SPEEDBOAT “ALMOST THERE” STILL IN MAUÉS'),
    T('TURISTA PROVA JAMBU E PEDE PRA DAR ENTREVISTA POR ESCRITO', 'TOURIST TRIES TONGUE-NUMBING JAMBU, ASKS TO REPLY IN WRITING'),
    T('GALO DA FRANCESA CANTA ÀS NOVE E CULPA O ENSAIO DE ONTEM', 'FRANCESA ROOSTER CROWS AT NINE, BLAMES LAST NIGHT’S REHEARSAL'),
    T('RÁDIO ALVORADA PEDE UM MINUTO DE SILÊNCIO E MANDA 14 ABRAÇOS', 'RADIO ALVORADA CALLS FOR A MINUTE OF SILENCE, GIVES 14 SHOUT-OUTS'),
  ],
  bad: [
    T('MORADOR ENCONTRA BOTIJÃO DENTRO DA PISCINA', 'LOCAL FINDS GAS CANISTER IN HIS POOL'),
    T('RUA AMANHECE COBERTA DE TUCUPI; VIZINHOS TRAZEM CUIA', 'STREET WAKES UP COVERED IN TUCUPI; NEIGHBOURS BRING BOWLS'),
    T('GARRAFÃO ROLA DA FRANCESA AO BUMBÓDROMO E PEDE MEIA-ENTRADA', 'WATER JUG ROLLS ALL THE WAY TO THE BUMBÓDROMO, ASKS FOR CONCESSION TICKET'),
    T('MURO DA RUA CORDOVIL PEDE INDENIZAÇÃO', 'WALL ON CORDOVIL STREET DEMANDS COMPENSATION'),
    T('CACHORRO CARAMELO DIRIGE MELHOR, DIZ PESQUISA', 'CARAMEL DOG DRIVES BETTER, STUDY FINDS'),
    T('TESTEMUNHAS CONFIRMAM QUE O POSTE ESTAVA PARADO', 'WITNESSES CONFIRM LAMPPOST WAS STANDING STILL'),
    T('MOTOCAR FAZ RETORNO; SOFÁ SEGUE RETO', 'MOTOCAR MAKES U-TURN; SOFA CARRIES STRAIGHT ON'),
    T('PASSAGEIRA DESEMBARCA E BEIJA O CHÃO DA PRAÇA DOS BOIS', 'PASSENGER GETS OUT, KISSES GROUND AT PRAÇA DOS BOIS'),
    T('TAMBAQUI CAI NA RAMPA DO PORTO E VOLTA PRA FAMÍLIA', 'TAMBAQUI SLIPS OFF PORT RAMP, REJOINS FAMILY'),
    T('GELO CHEGA AO DESTINO EM PONTO DE BEBER', 'ICE ARRIVES READY TO DRINK'),
    T('BANDEIRINHA MARCA IMPEDIMENTO DE GELADEIRA NO CAMPINHO', 'FRIDGE RULED OFFSIDE AT LOCAL FOOTBALL MATCH'),
    T('SEU ZECA RESERVA VAGA CATIVA PRO MOTOCAR NA OFICINA', 'ZECA SETS ASIDE PERMANENT GARAGE SPOT FOR MOTOCAR'),
    T('AÇAÍ RENDE OITO PORÇÕES E DUAS CAMISAS ROXAS', 'AÇAÍ DELIVERY YIELDS EIGHT SERVINGS AND TWO PURPLE SHIRTS'),
    T('ENCOMENDA MARCADA “FRÁGIL” AGORA CABE NUM ENVELOPE', 'PARCEL MARKED “FRAGILE” NOW FITS IN AN ENVELOPE'),
    T('GPS PEDE PRA DESCER NA PRÓXIMA ESQUINA', 'GPS ASKS TO GET OUT AT NEXT CORNER'),
    T('PIZZA SAI REDONDA E VIRA CALZONE NA PRIMEIRA CURVA', 'PIZZA LEAVES ROUND, BECOMES CALZONE AT FIRST TURN'),
    T('MOTOCAR RASPA NA ALEGORIA E GANHA ASAS DE ARARA', 'MOTOCAR CLIPS PARADE FLOAT, COMES AWAY WITH MACAW WINGS'),
    T('BOLO DE TRÊS ANDARES CHEGA TÉRREO', 'THREE-TIER CAKE ARRIVES AS A PANCAKE'),
    T('TONHO VENDE REPLAY DA BATIDA A DOIS REAIS NO MERCADO', 'TONHO SELLS CRASH REPLAYS FOR TWO REAIS AT THE MARKET'),
    T('PROCURADO PELA REPORTAGEM, FREIO NÃO RESPONDEU', 'BRAKES UNRESPONSIVE WHEN REACHED FOR COMMENT'),
  ],
};

export const STUNTS = {
  drift: T('DE LADO!', 'SIDEWAYS!'),
  bigDrift: T('CURVA CHIBATA!', 'EPIC DRIFT!'),
  air: T('VOOU!', 'AIRBORNE!'),
  bigAir: T('TIPO URUBU!', 'LIKE A VULTURE!'),
  near: T('RASPOU!', 'CLOSE ONE!'),
  tilt: T('DUAS RODAS!', 'TWO WHEELS!'),
  speed: T('PÓ-PÓ-PÓ NO TALO!', 'FULL THROTTLE!'),
  smash: T('OLHA A BAGUNÇA!', 'WHAT A MESS!'),
  catch: T('SEGUREI!', 'GOT IT!'),
  clean: T('PERFEITO!', 'PERFECT!'),
};

/** What each side sings back: toadas of the 2026 Festival, by title. Titles stay in Portuguese, they are names. */
export const CHANTS: Record<Team, Txt[]> = {
  garantido: [
    T('Gara-gara-gara-Garantido, amor!', 'Gara-gara-gara-Garantido, amor!'),
    T('Vermelho a vida toda!', 'Vermelho a vida toda! Red for life!'),
    T('Ninguém segura nosso amor!', 'Ninguém segura nosso amor! Nobody can hold it back!'),
    T('Arreda, que chegou a Garantidada!', 'Step aside, the Garantidada is here!'),
  ],
  caprichoso: [
    T('Esse é o brinquedo que canta seu chão!', 'Brinquedo que canta seu chão! The ox that sings its land!'),
    T('Eu escolhi ser Caprichoso!', 'Eu escolhi ser Caprichoso! I chose blue!'),
    T('É hoje! Lá vem o boi!', 'É hoje! Tonight is the night!'),
    T('Escuta o surdão do Bacuri!', 'Hear that? O surdão do Bacuri!'),
  ],
};

export const RIVAL_LINES = {
  start: [T('Tá tremendo? É o motor ou é tu?', 'Shaking? Is it the engine or is it you?'), T('Trouxe o balde pra lavar o meu?', 'Did you bring a bucket to wash mine?')],
  bump: [T('Ei! Isso é racha, não é bate-bate!', "Hey! It's a race, not bumper cars!")],
  ahead: [T('Come poeira, {meu consagrado|minha consagrada}!', 'Eat my dust, champ!'), T('Tá de freio de mão puxado, é?', 'Is your handbrake on?'), T('Te espero na linha de chegada!', "I'll wait for you at the finish line!")],
  behind: [T('Ei! Isso aí é turbo de quê?!', 'Hey! What kind of turbo is that?!'), T('Aproveita, que na reta eu te pego!', "Enjoy it, I'll get you on the straight!"), T('Meu motor tá frio, só isso!', "My engine's cold, that's all!")],
};

/** Radio Alvorada bulletins: hour of day and text. */
export const RADIO: { hour: number; text: Txt }[] = [
  { hour: 7.2, text: T('Bom dia, ilha! 29 graus e subindo. Quem tem pressa que beba guaraná!', 'Good morning, island! 29 degrees and rising. In a hurry? Drink guaraná!') },
  { hour: 8.4, text: T('Abrindo a manhã com “Brinquedo Que Canta Seu Chão”. Metade da ilha aumenta o volume, metade finge que o rádio quebrou.', 'Opening the morning with “Brinquedo Que Canta Seu Chão”. Half the island turns it up, half pretends the radio is broken.') },
  { hour: 9.6, text: T('Recreio atracando no porto. Cuidado com turista atravessando de olho no celular.', 'Riverboat docking at the port. Watch out for tourists crossing while filming.') },
  { hour: 10.8, text: T('Pedido da Baixa do São José: “Perrecheiro”. Pedido da Francesa: qualquer uma, menos “Perrecheiro”.', 'Request from Baixa do São José: “Perrecheiro”. Request from Francesa: anything but “Perrecheiro”.') },
  { hour: 12, text: T('Meio-dia! 36 graus na sombra, e a sombra tá ocupada.', 'Noon! 36 degrees in the shade, and the shade is taken.') },
  { hour: 14.3, text: T('Achado e perdido: um botijão azul descendo a ladeira sozinho.', 'Lost and found: one blue canister rolling downhill on its own.') },
  { hour: 15.4, text: T('No ar, “Parintins: Portal do Encantamento”. Dizem que o portal fica no porto, logo depois da fila.', 'On air, “Parintins: Portal do Encantamento”. They say the portal is at the port, right after the queue.') },
  { hour: 16.6, text: T('Caiu a temperatura: 33! Já dá pra pegar um casaco.', 'Temperature dropped to 33! Time for a sweater.') },
  { hour: 18.1, text: T('Pôr do sol na orla. Se tu não parou pra ver, tu não é daqui.', "Sunset on the riverfront. If you didn't stop to look, you're not from here.") },
  { hour: 19, text: T('Dona Creuza oferece “Eu Escolhi Ser Caprichoso” ao marido, que escolheu ser Garantido.', 'Dona Creuza dedicates “Eu Escolhi Ser Caprichoso” to her husband, who chose to be Garantido.') },
  { hour: 20, text: T('Tem ensaio na Cidade Garantido e no Curral Zeca Xibelão. A ilha não dorme, só cochila.', "Rehearsals tonight at Cidade Garantido and Curral Zeca Xibelão. The island doesn't sleep, it naps.") },
  { hour: 22, text: T('Última chamada pro tacacá. Quem tomou, treme. Quem não tomou, treme de vontade.', 'Last call for tacacá. If you had some, you tingle. If not, you tremble for it.') },
];

/** Mid-ride dares: finish one before the timer runs out for a cash tip. */
export const REQUESTS = {
  drift: T('Faz um drift bonito aí!', 'Do a pretty drift!'),
  boost: T('Solta o turbo, man{o|a}!', 'Hit the turbo, {man|girl}!'),
  horn: T('Buzina pro povo!', 'Honk for the people!'),
  near: T('Tira um fino daquela moto!', 'Shave past that motorbike!'),
  fast: T('Quero ver passar de {n} por hora!', 'Let me see you pass {n} km/h!'),
  smash: T('Derruba umas cadeiras, ninguém gosta delas!', 'Knock over some chairs, nobody likes them!'),
};

// ---------------------------------------------------------------- the street
//
// Short: they go in a balloon that is read while driving past, two lines on a phone at most (test/banter.test.ts counts).
// Each rule says when its lines fit and how well (`w`); what is odd about the moment weighs more than who is speaking.

const on = (w: number, when: (m: Moment) => boolean, ...say: Txt[]): Rule<Moment> => ({ w, when, say });

const grown = (m: Moment) => m.kind !== 'kid' && m.kind !== 'tourist';
/** Locals of any age. */
const local = (m: Moment) => m.kind !== 'tourist';
/** Going slowly enough to exchange a word. */
const calm = (m: Moment) => m.speed < 9;
const idle = (m: Moment) => m.speed < 1.5;
const night = (m: Moment) => m.hour >= 18.7 || m.hour < 5;
const at = (...ids: string[]) => (m: Moment) => ids.includes(m.place);
const carries = (...kinds: CargoKind[]) => (m: Moment) => !!m.load && kinds.includes(m.load);
const wears = (...some: AccessoryId[]) => (m: Moment) => some.some((a) => m.wears.includes(a));
const BOI: CargoKind[] = ['boiGarantido', 'boiCaprichoso'];
const FLOATS: CargoKind[] = ['alegoriaOnca', 'alegoriaArara', 'alegoriaCobra'];

/** Small talk of whoever the motocar gets close to. */
export const STREET: Rule<Moment>[] = [
  // ---- the time of day
  on(2, (m) => grown(m) && m.hour < 10,
    T('Bom dia, maninh{o|a}! Já tomou café?', 'Morning, friend! Had your coffee yet?'),
    T('Essa hora e já tá {pávulo|pávula} assim?', 'This early and already showing off?'),
    T('Cedo assim, só tu e o padeiro!', "This early it's just you and the baker!")),
  on(3, (m) => grown(m) && m.hour >= 11 && m.hour < 15.5 && !m.rain,
    T('Que quentura! Até a sombra tá suando.', 'What heat! Even the shade is sweating.'),
    T('Me leva contigo? É só pelo vento.', 'Take me along? I just want the breeze.'),
    T('No teu tanque dá pra fritar um ovo!', 'You could fry an egg on that tank!'),
    T('Nem calango sai nesse sol, parente.', 'Not even the lizards are out in this sun.')),
  on(4, (m) => local(m) && m.hour >= 17.4 && m.hour < 18.7 && !m.rain,
    T('Espia esse pôr do sol, vai devagar!', 'Look at that sunset, slow down!'),
    T('Hora boa de ficar de bubuia.', 'Perfect time to just float about.')),
  on(3, (m) => grown(m) && night(m),
    T('Essa hora só tu e os carapanãs.', "At this hour it's just you and the bugs."),
    T('Moço de chapéu pedindo carona? Não para!', "A man in a hat wants a lift? Don't stop!"),
    T('Boa noite! Cuidado com a Cobra Grande.', 'Good night! Mind the Great Snake.'),
    T('Baixa esse farol, parente! Não vejo nada.', "Dip those lights, cousin! I can't see a thing.")),
  on(1, grown,
    T('Espia só, lá vai {ele|ela} de novo.', 'Look at that, there {he|she} goes again.'),
    T('Tu passa mais aqui que carapanã!', 'You come by more often than mosquitoes!'),
    T('Buzina lá em casa e diz que eu já vou!', "Honk at my place and say I'm coming!"),
    T('Vai pra onde, parente? Me leva!', 'Where to, cousin? Take me with you!'),
    T('Eita, que hoje tem frete!', 'Well, somebody has work today!')),

  // ---- the weather
  on(9, (m) => grown(m) && m.rain,
    T('Que toró! Te abriga, les{o|a}!', 'What a downpour! Take cover, silly!'),
    T('Troca esse motocar por uma canoa!', 'Swap that motocar for a canoe!'),
    T('Tá chovendo até dentro de casa!', "It's raining even inside my house!"),
    T('Não espirra água em mim! ...Espirrou.', "Don't splash me! ...And you splashed me.")),
  on(9, (m) => m.kind === 'kid' && m.rain, T('Passa na poça! Passa na poça!', 'Hit the puddle! Hit the puddle!')),
  on(9, (m) => local(m) && m.flood, T('Passa na valeta! ...Não, não passa!', "Hit the gutter! ...No, no, please don't!"), T('Essa valeta já tem até peixe!', 'There are fish in that gutter by now!')),
  on(9, (m) => m.kind === 'tourist' && m.rain, T('Isso é chuva ou o rio subiu?', 'Is this rain, or did the river come up?')),

  // ---- how it is being driven
  on(6, (m) => local(m) && m.speed > 14,
    T('Isso é motocar ou é voadeira?!', 'Is that a motocar or a speedboat?!'),
    T('Égua! Lá se foi meu chapéu!', 'Whoa! There goes my hat!'),
    T('Tão ligeiro que eu nem termi...', "So fast I couldn't even finis..."),
    T('Devagar, {leso|lesa}! Aqui mora gente!', 'Slow down, silly! People live here!')),
  on(6, (m) => local(m) && m.speed > 11 && night(m),
    T('Passou que nem visagem!', 'Went by like a ghost!'),
    T('Valei-me! Era gente ou assombração?', 'Heaven help me! Was that a person?')),
  on(7, (m) => local(m) && m.boost,
    T('Isso é guaraná de Maués puro!', "That's pure Maués guaraná!"),
    T('Bebeu o quê, esse motocar?!', 'What has that motocar been drinking?!')),
  on(7, (m) => local(m) && m.drift,
    T('Curva chibata! Faz de novo!', 'Wicked corner! Do it again!'),
    T('Vai gastar o pneu todo, {pávulo|pávula}!', "You'll burn those tyres, show-off!")),
  on(5, (m) => grown(m) && idle(m) && !m.riders,
    T('Quebrou ou tá só de bubuia?', 'Broken down, or just floating?'),
    T('Tá {perdido|perdida}? A ilha é pequena, maninh{o|a}.', "Lost? It's a small island, friend."),
    T('Já que parou, me empresta dez reais?', 'Since you stopped, lend me ten reais?')),

  // ---- the state of the motocar
  on(8, (m) => grown(m) && m.wreck,
    T('Esse motocar tá todo escangalhado!', 'That motocar is falling to bits!'),
    T('Caiu uma peça! ...Caiu outra!', 'You dropped a part! ...And another one!'),
    T('Isso aí anda na fé, né?', 'That thing runs on faith, right?')),
  on(12, (m) => grown(m) && m.dry, T('Secou o tanque? Empurro por um tacacá!', "Out of fuel? I'll push for a tacacá!")),
  on(4, (m) => local(m) && m.flashy,
    T('Espia a pavulagem dessa pintura!', 'Would you look at that show-off paint!'),
    T('Que motocar chibata, maninh{o|a}!', "That's one fine motocar, friend!")),
  on(4, (m) => local(m) && wears('penas', 'testeira', 'leque')(m),
    T('Tá mais enfeitado que o meu boi!', "You're wearing more feathers than my ox!"),
    T('Que pena bonita! Solta uma aí!', 'What lovely feathers! Drop me one!')),
  on(4, (m) => local(m) && wears('arara')(m), T('Essa arara é de verdade? Ela piscou!', 'Is that macaw real? It blinked at me!')),
  on(4, (m) => local(m) && wears('remos')(m), T('Remo no motocar? Vai pra onde assim?', 'Paddles on a motocar? Going where?')),
  on(4, (m) => local(m) && wears('paneiro')(m), T('Tem pacovã nesse paneiro? Joga uma!', 'Plantains in that basket? Toss me one!')),
  on(3, (m) => local(m) && wears('sementes', 'palha', 'grafismo')(m), T('Foi feito aqui na ilha, né? Dá pra ver!', 'Made right here, was it? It shows!')),
  on(4, (m) => local(m) && m.loud && calm(m), T('Aumenta, que essa eu sei cantar!', 'Turn it up, I know this one!')),
  on(9, (m) => grown(m) && m.loose && !m.runaway, T('Ei! Caiu coisa tua lá atrás!', 'Hey! You dropped something back there!')),
  on(18, (m) => !!m.runaway,
    T('Corre! Ele é mais ligeiro que tu!', 'Run! It is faster than you are!'),
    T('Lá vai ele! Vai parar em Nhamundá!', 'There it goes! Next stop, Nhamundá!')),
  on(18, (m) => m.runaway === 'botijao',
    T('Teu botijão passou aqui, com pressa!', 'Your canister came by, in a hurry!'),
    T('Olha o gás! ...Olha o gás MESMO!', 'Gas! ...No, really, LOOK OUT, gas!')),
  on(18, (m) => m.runaway === 'galao', T('Tua água tá indo embora, maninh{o|a}!', 'Your water is running away, friend!'), T('Pega! Vinte litros descendo a rua!', 'Grab it! Twenty litres on the loose!')),
  on(4, (m) => local(m) && m.famous && !m.racing,
    T('É {ele|ela}! O motocar do jornal!', "It's {him|her}! The one from the paper!"),
    T('Autografa a minha chinela?', 'Would you sign my flip-flop?')),

  // ---- what it carries
  on(8, (m) => local(m) && carries('botijao')(m),
    T('Olha o gás! Deixa um aqui em casa!', 'Gas delivery! Leave one at my place!'),
    T('Se cair, espoca! Se chiar, corre!', 'If it falls, boom! If it hisses, run!')),
  on(9, (m) => local(m) && carries('caixaPeixe', 'pirarucu')(m),
    T('Axi, que pitiú!', 'Phew, what a fishy pong!'),
    T('Esse peixe tá fresco ou tá fugindo?', 'Is that fish fresh or on the run?'),
    T('Tem três gatos te seguindo, viu?', 'There are three cats following you, eh?')),
  on(9, (m) => local(m) && carries('bodo')(m),
    T('O bodó de carona e eu aqui a pé!', 'The bodó gets a lift and I have to walk!'),
    T('Esse bodó tá me encarando!', 'That bodó is staring at me!')),
  on(9, (m) => local(m) && carries('tacaca')(m),
    T('Devagar com esse tacacá, criatura!', 'Easy with that tacacá, creature!'),
    T('Se for derramar, derrama na minha cuia!', 'If you must spill it, use my bowl!')),
  on(8, (m) => grown(m) && carries('acai')(m), T('Tá pingando açaí! Vou atrás com a cuia!', "It's dripping açaí! I'll get my bowl!")),
  on(8, (m) => grown(m) && carries('gelo')(m), T('Tá entregando gelo ou lavando a rua?', 'Delivering ice or washing the street?')),
  on(10, (m) => local(m) && carries('flau')(m), T('Deixa cair um flau, só unzinho!', 'Drop one ice pop, just a little one!')),
  on(8, (m) => grown(m) && carries('pacova')(m), T('Deixa uma pacovã! Eu frito e te chamo.', "Leave one plantain! I'll fry it for us.")),
  on(8, (m) => grown(m) && carries('farinha')(m), T('Tu tem a farinha, eu tenho o peixe. Bora?', 'You have farinha, I have fish. Deal?')),
  on(8, (m) => local(m) && carries('frutas')(m), T('Cupuaçu! Senti o cheiro daqui!', 'Cupuaçu! I can smell it from here!')),
  on(8, (m) => grown(m) && carries('galao')(m),
    T('Passou a água e eu aqui secando!', 'There goes the water, and me so thirsty!'),
    T('Deixa um garrafão! O meu tá só o ar.', 'Leave me a jug! Mine is down to air.')),
  on(9, (m) => grown(m) && carries('engradado')(m),
    T('Grade cheia! Onde é a festa, maninh{o|a}?', "A full crate! Where's the party, friend?"),
    T('Cuidado! Tem gente rezando por ela.', 'Careful! People are praying for that.'),
    T('Escuta o tlim-tlim... É toada, isso aí!', "Hear that clinking... It's a toada!")),
  on(9, (m) => local(m) && carries('piracui', 'caboquinho')(m),
    T('Que cheiro! Tô na broca, maninh{o|a}!', "That smell! I'm starving, friend!"),
    T('Deixa cair um aí que eu nem conto!', "Drop one, I won't tell a soul!")),
  on(9, (m) => grown(m) && carries('remedio')(m), T('É remédio? Arreda, povo, deixa passar!', 'Medicine? Move over, let {him|her} through!')),
  on(9, (m) => local(m) && m.job === 'move',
    T('Tua mudança passeia mais que eu!', 'That furniture gets out more than I do!'),
    T('Leva a casa também, já que foi tudo!', "Take the house too, while you're at it!")),
  on(11, (m) => local(m) && carries('cama')(m),
    T('Essa cama tá feita? É só um cochilo!', 'Is that bed made? Just a quick nap!'),
    T('Tu dirige e eu durmo aí em cima. Fechado?', 'You drive, I sleep up there. Deal?')),
  on(11, (m) => local(m) && carries('arCondicionado')(m),
    T('Central de ar! Liga aí, só um tiquinho!', 'An air conditioner! Switch it on, just a bit!'),
    T('Leva lá pra casa! A rua toda vai junto.', 'Bring it to mine! The whole street will come.')),
  on(11, (m) => local(m) && carries('ventilador')(m),
    T('Ventilador ligado no vento! Que economia!', 'A fan that runs on wind! What a saving!'),
    T('Vira ele pra cá quando passar!', 'Point that at me on your way past!')),
  on(11, (m) => local(m) && carries('rede')(m), T('Essa rede já vem com o cochilo?', 'Does that hammock come with the nap?')),
  on(11, (m) => local(m) && carries('sofa')(m), T('Para aí, que eu quero sentar!', 'Stop there, I want to sit down!')),
  on(11, (m) => local(m) && carries('geladeira')(m), T('Tem alguma coisa gelada aí dentro?', 'Anything cold in there?')),
  on(12, (m) => local(m) && carries(...FLOATS)(m),
    T('Égua da alegoria maceta!', 'Whoa, that float is enormous!'),
    T('Se cair uma pena, eu guardo!', "If a feather falls off, it's mine!"),
    T('Devagar! Isso é seis meses de cola!', "Easy! That's six months of glue!")),
  on(20, (m) => m.side !== 'theirs' && carries(...BOI)(m),
    T('É ele! É o {boi}! Tô chorando!', "It's him! It's {boi}! I'm crying!"),
    T('Passa devagar, deixa eu ver meu boi!', 'Go slow, let me see my ox!')),
  on(20, (m) => m.side === 'theirs' && carries(...BOI)(m), T('Não olho, não olho... Tá bonito, vai.', "Not looking, not looking... Fine, he's pretty.")),
  on(5, (m) => grown(m) && m.riders && m.job !== 'tourist',
    T('Lotado até o tucupi!', 'Packed to the rafters!'),
    T('Cabe mais um? Eu vou na garupa!', "Room for one more? I'll hang on!")),
  on(6, (m) => local(m) && m.job === 'tourist' && m.riders,
    T('Quem come jaraqui não sai mais daqui, viu?', "Eat jaraqui and you'll never leave, you know!"),
    T('Tira uma foto minha! Eu sou patrimônio!', "Take my picture! I'm local heritage!")),
  on(14, (m) => local(m) && m.racing,
    T('É racha! Arreda, arreda!', "It's a race! Clear the road!"),
    T('Não deixa o contrário passar!', "Don't let the other side through!"),
    T('Dez reais no motocar da frente!', 'Ten reais on whoever is in front!')),

  // ---- who is speaking
  on(6, (m) => m.kind === 'kid' && m.doing !== 'play',
    T('Me dá uma volta! Só uma! Duas!', 'Give me a ride! Just one! Two!'),
    T('Aposto que eu corro mais que tu!', 'I bet I can outrun you!'),
    T('Viu minha curica? Voou pra lá!', 'Seen my paper kite? It flew that way!'),
    T('Quando eu crescer quero um desse!', 'When I grow up I want one of those!')),
  on(9, (m) => m.doing === 'play',
    T('Foi gol! Tu viu, né? Fala que viu!', 'Goal! You saw it, right? Say you did!'),
    T('Falta um no gol! Bora?', 'We need a goalie! You in?'),
    T('Cuidado com a bola, motocar!', 'Mind the ball, motocar!')),
  on(5, (m) => m.kind === 'elder',
    T('No meu tempo era no remo, {curumim|cunhantã}.', 'In my day we paddled, kid.'),
    T('Conheci teu avô. Esse corria mais!', 'I knew your grandpa. He was faster!'),
    T('Devagar, {meu filho|minha filha}, o rio não foge.', 'Slow down, child, the river can wait.'),
    T('Já comeu hoje? Tá tão magrinh{o|a}!', "Have you eaten today? You're so thin!")),
  on(7, (m) => m.doing === 'sit',
    T('Tô aqui só fiscalizando a rua.', "I'm just supervising the street."),
    T('Banco bom, sombra boa, vida boa.', 'Good bench, good shade, good life.'),
    T('Senta, que a fofoca tá fresca.', 'Sit down, the gossip is fresh.')),
  on(6, (m) => grown(m) && m.doing === 'chat' && m.kind !== 'vendor',
    T('...e aí ela... Disfarça, {ele|ela} tá olhando!', "...and then she... Hush, {he|she}'s looking!"),
    T('A gente não tava falando de ti. Juro!', "We weren't talking about you. Honest!"),
    T('É {esse|essa} aí que corre? Espia!', 'Is that the fast one? Look!')),
  on(12, (m) => m.doing === 'photo',
    T('Tira outra! Eu pisquei, o boi não.', "One more! I blinked, the ox didn't."),
    T('Sai da frente, motocar! Tô na foto!', "Move, motocar! You're in my picture!"),
    T('Pega o boi todo! O chifre também!', 'Get the whole ox in! Horns and all!')),
  on(6, (m) => m.doing === 'carry',
    T('Vai pra lá? Leva essa caixa, vai!', 'Going that way? Take this box, please!'),
    T('E eu aqui, fazendo frete na mão...', 'And here I am, hauling by hand...')),
  on(9, (m) => m.doing === 'cross',
    T('Calma! Tô atravessando, les{o|a}!', "Hold on! I'm crossing here, silly!"),
    T('Me espera passar, maninh{o|a}!', 'Let me get across, friend!')),
  on(4, (m) => m.kind === 'worker' && !m.place,
    T('Bora trocar? Tu carrega, eu dirijo.', 'Want to swap? You haul, I drive.'),
    T('Trabalhando ou passeando?', 'Working or sightseeing?')),
  on(8, (m) => m.kind === 'tourist',
    T('Olha! Um tuk-tuk da Amazônia!', 'Look! An Amazon tuk-tuk!'),
    T('Qual boi é melhor? ...Falei besteira?', 'Which ox is best? ...Was it something I said?'),
    T('Aqui tem inverno? Qual dia?', 'Is there a winter here? Which day?'),
    T('Comi jaraqui. Agora eu moro aqui.', 'I ate jaraqui. Now I live here.'),
    T('O boto vai na festa? Que horas?', 'Is the dolphin going to the party? When?')),
  on(9, (m) => m.side === 'ours',
    T('É dos nossos! Buzina aí!', "You're one of ours! Honk!"),
    T('Tem sangue {cor} até o tucupi!', 'That one bleeds {cor}!')),
  on(8, (m) => m.kind === 'fan' && m.team === 'garantido', ...CHANTS.garantido),
  on(8, (m) => m.kind === 'fan' && m.team === 'caprichoso', ...CHANTS.caprichoso),
  on(10, (m) => m.doing === 'dance' && m.side !== 'theirs', T('Desce e dança! Dois pra lá, dois pra cá!', 'Come and dance! Two steps left, two right!')),
  on(16, (m) => m.side === 'theirs',
    T('Ih, lá vem o contrário...', 'Ugh, here comes the other side...'),
    T('Errou o lado, parente! É pra lá!', "Wrong side, cousin! It's that way!"),
    T('Motocar bonito. O boi é que não ajuda.', 'Nice motocar. Shame about the ox.')),

  // ---- where
  on(16, (m) => m.kind === 'vendor' && at('tacaca')(m),
    T('Tacacá pelando! Senta, que esfria.', 'Boiling tacacá! Sit down, it cools.'),
    T('Um tacacá nesse calor? Claro que sim!', 'Tacacá in this heat? Of course!')),
  on(16, (m) => m.kind === 'vendor' && at('mercado')(m),
    T('Tambaqui! Espia o olho dele, tá vivo!', "Tambaqui! Look at those eyes, he's alive!"),
    T('Farinha da boa! Prova, prova!', 'Proper farinha! Have a taste!')),
  on(16, (m) => m.kind === 'vendor' && at('peixaria')(m), T('Traz peixe, leva caldeirada!', 'Bring me fish, take home stew!')),
  on(16, (m) => m.kind === 'vendor' && at('acaiteria')(m), T('Açaí é com farinha! Granola é heresia.', 'Açaí goes with farinha! Granola is heresy.')),
  on(16, (m) => m.kind === 'vendor' && at('kikao')(m), T('Kikão completo! Com bodó ou sem?', 'Loaded hot dog! With or without bodó?')),
  on(16, at('goela'),
    T('Tá com sede? Pois paga antes.', 'Thirsty? Right. Pay first.'),
    T('Água cura tudo. Cerveja faz esquecer.', 'Water cures it all. Beer makes you forget.')),
  on(16, at('gelo'), T('Gelo! O único frio de Parintins!', 'Ice! The only cold thing in Parintins!')),
  on(16, (m) => local(m) && at('costura')(m), T('Minha fantasia sai em junho. Algum junho.', "My costume will be ready in June. Some June.")),
  on(16, (m) => local(m) && at('chiado')(m), T('Sem som? Bate do lado. É técnica.', "No sound? Hit the side. It's a technique.")),
  on(16, at('deposito_gas'), T('Botijão cheio, bolso vazio. É a vida.', "Full canisters, empty pockets. That's life.")),
  on(16, at('oficina'),
    T('O Zeca mandou trocar esse óleo!', 'Zeca says you need an oil change!'),
    T('Entra! O café e a graxa tão frescos.', 'Come in! The coffee and the grease are fresh.')),
  on(16, at('posto_centro', 'posto_baixa', 'posto_francesa'),
    T('Completa, parente? Ou vai na fé?', 'Fill it up, cousin? Or running on faith?'),
    T('Gasolina subiu. O calor também.', 'Petrol went up. So did the heat.')),
  on(9, (m) => local(m) && at('porto')(m),
    T('O recreio atrasou. Só umas seis horas.', 'The riverboat is late. Only six hours.'),
    T('Tem mala demais e parente de menos!', 'Too many bags and not enough cousins!')),
  on(9, (m) => local(m) && at('catedral')(m), T('Reza por mim, que eu rezo pelo teu freio.', "Pray for me, I'll pray for your brakes.")),
  on(9, at('hospital'), T('Buzina não! Aqui é hospital!', 'No honking! This is a hospital!')),
  on(9, at('aeroporto'), T('Achei que era avião decolando!', 'I thought it was a plane taking off!')),
  on(9, (m) => local(m) && at('francesa')(m), T('Desci da rabeta agora. O chão tá mexendo!', 'Just off the canoe. The ground is moving!')),
  on(9, at('cantagalo'), T('Larga esse frete e vem pra água!', 'Drop that job and get in the water!')),
  on(9, (m) => local(m) && at('aninga')(m),
    T('Tem farinha saindo do forno! Estaciona!', 'Farinha fresh from the oven! Pull over!'),
    T('Santa Terezinha te guarde nesse barro!', 'Saint Thérèse keep you on that mud!')),
  on(9, (m) => local(m) && at('parananema')(m), T('O espantalho é dos dois bois. Dá certo!', 'The scarecrow backs both oxen. It works!')),
  on(9, (m) => local(m) && at('macurany')(m), T('Olha pra cima! Castanha não avisa!', 'Look up! Brazil nuts give no warning!')),
  on(9, (m) => local(m) && at('campinho')(m), T('Toca a bola! ...Passou por cima dela.', 'Pass the ball! ...You drove over it.')),
  on(12, (m) => m.side !== 'theirs' && at('curral_garantido', 'curral_caprichoso')(m), T('Entra! O ensaio é de graça, o suor também.', 'Come in! Rehearsal is free, so is the sweat.')),
  on(9, (m) => local(m) && at('bumbodromo')(m), T('Em junho aqui não cabe nem suspiro.', "Come June you can't even fit a sigh in here.")),
  on(9, at('galpao_garantido', 'galpao_caprichoso'), T('Tem pena secando! Não respira!', "Feathers drying! Don't breathe!")),
];

/** Somebody had to jump out of the way. */
export const DODGED: Rule<Moment>[] = [
  on(3, grown,
    T('Telezé?!', 'Are you nuts?!'),
    T('Te orienta, motocar!', 'Get a grip, motocar!'),
    T('Quase que eu viro visagem!', 'You nearly made a ghost of me!'),
    T('Nem triscou! ...Mas quase, né?', 'Never touched me! ...But close, eh?'),
    T('Calçada é pra gente, {leso|lesa}!', 'Pavements are for people, silly!'),
    T('Égua, maninh{o|a}! Que susto!', 'Whoa, friend! You scared me!'),
    T('Quer me levar no para-choque, é?', 'Planning to take me on the bumper?'),
    T('Freia esse bicho, criatura!', 'Brake that beast, you creature!'),
    T('Meu coração caiu ali. Não pisa!', "My heart fell out over there. Don't step on it!"),
    T('Mas olha já {esse leso|essa lesa}!', 'Well, would you look at this fool!')),
  on(8, (m) => m.kind === 'elder',
    T('Valei-me, Nossa Senhora do Carmo!', 'Our Lady of Carmo, save me!'),
    T('Pulei! Fazia vinte anos que eu não pulava!', 'I jumped! First time in twenty years!'),
    T('Eu tenho oitenta anos, {curumim|cunhantã}!', "I'm eighty years old, kid!")),
  on(9, (m) => m.kind === 'kid',
    T('Errou! Errou! Não me pega!', "Missed! Missed! Can't catch me!"),
    T('De novo! De novo!', 'Again! Again!')),
  on(9, (m) => m.kind === 'tourist',
    T('Isso tava incluído no passeio?!', 'Was that included in the tour?!'),
    T('Socorro! Isso é típico daqui?', 'Help! Is this a local custom?')),
  on(9, (m) => m.side === 'theirs', T('Só podia ser do contrário!', 'It had to be the other side!')),
  on(7, (m) => m.side === 'ours', T('Calma, que eu torço pra ti!', "Easy, I'm on your side!")),
  on(9, (m) => m.kind === 'vendor', T('Na minha banca, não! É meu ganha-pão!', 'Not my stall! It feeds my family!')),
];

/** Somebody answers the horn. */
export const HONKED: Rule<Moment>[] = [
  on(3, grown,
    T('Fala, motocar!', 'Hey, motocar!'),
    T('Já ouvi, parente!', 'I heard you, cousin!'),
    T('Buzina mais, que esse ouvido é ruim!', "Louder, that's my bad ear!")),
  on(9, (m) => m.kind === 'kid', T('Faz de novo! Faz de novo!', 'Do it again! Do it again!')),
  on(7, (m) => m.kind === 'elder', T('Que zoada, {menino|menina}! Eu escuto bem!', 'What a racket, {boy|girl}! My ears are fine!')),
  on(9, (m) => m.kind === 'vendor', T('Buzinou, tem que comprar!', 'You honk it, you buy it!')),
  on(9, (m) => m.kind === 'tourist', T('Será que {ele|ela} me deu bom dia?', 'Did {he|she} just say good morning to me?')),
  on(9, (m) => m.side === 'ours', T('Ê, meu boi!', "That's my ox!"), T('É dos nossos! Buzina mais!', "You're one of ours! Louder!")),
  on(6, (m) => m.side === 'ours' && m.team === 'garantido', ...CHANTS.garantido),
  on(6, (m) => m.side === 'ours' && m.team === 'caprichoso', ...CHANTS.caprichoso),
  on(9, (m) => m.side === 'theirs', T('Buzina pro teu boi, {contrário|contrária}!', 'Go and honk at your own ox!')),
  on(9, at('hospital'), T('Psiu! Tem gente dormindo!', 'Shh! People are sleeping!')),
];

/** Something on the pavement got flattened. */
export const SMASHED: Rule<Moment>[] = [
  on(2, () => true,
    T('Esbandalhou tudo!', 'You wrecked the lot!'),
    T('E quem vai juntar isso, hein?', "And who's picking that up, eh?"),
    T('Deixa, eu nem gostava mesmo.', 'Leave it, I never liked it anyway.')),
  on(9, (m) => m.prop === 'chair' || m.prop === 'table' || m.prop === 'stool', T('Eu ia sentar aí!', 'I was about to sit there!')),
  on(9, (m) => m.prop === 'fruitCrate' || m.prop === 'crate' || m.prop === 'sack', T('Meu tucumã! Era o almoço!', 'My tucumã! That was lunch!')),
  on(9, (m) => m.prop === 'bin', T('Acabei de varrer essa calçada!', 'I just swept this pavement!')),
  on(9, (m) => m.prop === 'cooler' || m.prop === 'bottleCrate', T('O guaraná, não! Tudo menos o guaraná!', 'Not the guaraná! Anything but that!')),
];

/** Drivers: what any of them might say, and some more by what they drive. */
type OnWheels = Partial<Record<TrafficKind, Txt[]>> & { any: Txt[] };
const MIRROR = [T('Meu retrovisor, maninh{o|a}!', 'My mirror, friend!')];

/** Colleagues who come the other way. */
export const COLLEAGUES: Partial<Record<TrafficKind, Txt[]>> = {
  motocar: [
    T('Fala, colega! Bom frete!', 'Hey, colleague! Good load to you!'),
    T('Tem lombada nova lá na frente!', "There's a new speed bump up ahead!"),
    T('Hoje tá bom de passageiro, viu?', 'Plenty of passengers about today, eh?'),
  ],
  tricycle: [
    T('Troco a tua gasolina pela minha perna!', "I'll swap your petrol for my legs!"),
    T('O meu não gasta nada. Só eu.', 'Mine burns no fuel. It only burns me.'),
  ],
};

/** The motocar just shaved past. */
export const SCRAPED: OnWheels = {
  any: [
    T('Nem triscou, parente!', 'Not even a scratch, cousin!'), T('Tirou tinta, hein?', 'That took some paint off, eh?'), T('Passou raspando, {seu pávulo|sua pávula}!', 'Cutting it fine, show-off!'),
    T('Senti até o vento, parente!', 'I felt the breeze, cousin!'),
  ],
  motorbike: MIRROR,
  hatchback: MIRROR,
  pickup: MIRROR,
  motocar: [T('Ê, colega! Deixa rua pra mim!', 'Hey, colleague! Leave me some road!')],
  bicycle: [T('Eu tô na perna, tem dó!', "I'm pedalling here, have mercy!")],
  tricycle: [T('Tem dó, eu ando é na perna!', 'Have mercy, I run on legs!')],
  minibus: [T('Tem vinte pessoas aqui dentro!', 'There are twenty people in here!')],
};

/** The motocar ran into them. */
export const HIT: OnWheels = {
  any: [
    T('Olha já! E quem paga isso?', 'Oh, lovely! And who pays for this?'), T('Isso vai sair do teu frete!', "That's coming out of your fare!"), T('Desce aí, que eu quero conversar!', 'Get down here, I want a word!'),
    T('Foi sem querer? Diz que foi!', 'Was that an accident? Say it was!'), T('Acabou de sair da oficina!', 'It just left the workshop!'),
  ],
  motorbike: [T('Minha moto! Faltam quarenta parcelas!', 'My bike! Forty payments to go!')],
  motocar: [T('Colega batendo em colega? Olha já!', 'Crashing into a colleague? Really?')],
  bicycle: [T('Ai, minha magrela!', 'Ouch, my poor bike!')],
  tricycle: [T('Esbandalhou meu triciclo!', 'You wrecked my trike!')],
  minibus: [T('Vinte testemunhas, maninh{o|a}! Vinte!', 'Twenty witnesses, friend! Twenty!')],
};

/** The motocar is in their way. */
export const BLOCKED: Txt[] = [
  T('Tá de bubuia no meio da rua, é?', 'Just floating in the middle of the road?'),
  T('Arreda, parente! Tem gente viva aqui!', 'Move over, cousin! Some of us are alive!'),
  T('Anda, que o meu tacacá tá esfriando!', 'Move it, my tacacá is getting cold!'),
  T('Dormiu, maninh{o|a}?', 'Did you fall asleep, friend?'),
];

// ---------------------------------------------------------------- at the door

/** What somebody waiting for the motocar knows about the job. */
export interface Wait {
  kind: JobKind;
  load: CargoKind | null;
  keep: Keep | null;
  late: boolean;
}
const waits = (w: number, when: (j: Wait) => boolean, ...say: Txt[]): Rule<Wait> => ({ w, when, say });

/** The supplier, or whoever wants a ride, sees it coming. */
export const HAIL: Rule<Wait>[] = [
  waits(2, () => true, T('Aqui, motocar! Aqui, ó!', 'Over here, motocar! Here!'), T('Encosta aqui, maninh{o|a}!', 'Pull up right here, friend!')),
  waits(6, (j) => j.kind === 'gas', T('Os botijões tão prontos! Encosta!', 'The canisters are ready! Pull up!')),
  waits(6, (j) => j.kind === 'bebida', T('Encosta! Pesa, e eu tô de chinelo!', "Pull up! It's heavy and I'm in flip-flops!")),
  waits(6, (j) => j.keep === 'hot', T('Corre, que tá saindo do fogo!', "Hurry, it's just off the stove!")),
  waits(6, (j) => j.keep === 'cold', T('Ligeiro, que tá pingando!', "Quick, it's dripping already!")),
  waits(6, (j) => j.kind === 'fish', T('Encosta, que o peixe não espera!', "Pull up, fish won't wait!")),
  waits(6, (j) => j.kind === 'move', T('É só isso aqui. E aquilo. E aquilo ali.', "It's just this. And that. And that too.")),
  waits(6, (j) => j.kind === 'float', T('Traz a carroceria, que ela é maceta!', "Bring the bed round, she's a big one!")),
  waits(9, (j) => j.kind === 'pax', T('Motocar! Ei! Tem lugar?', 'Motocar! Hey! Any seats?'), T('Para, para, para! É aqui!', 'Stop, stop, stop! Over here!')),
  waits(9, (j) => j.kind === 'tourist', T('É esse o nosso transporte? Que máximo!', 'Is that our ride? How brilliant!')),
];

/** Parting advice while the bed is being loaded. */
export const LOADING: Rule<Wait>[] = [
  waits(1, () => true, T('Vai com Deus e devagar na lombada!', 'Go with God, and easy on the bumps!')),
  waits(9, (j) => j.load === 'botijao', T('Trata que nem ovo. Ovo que espoca!', 'Treat them like eggs. Eggs that go boom!'), T('Tá cheinho! Lombada, só no passinho.', 'Full to the top! Bumps at walking pace.'), T('Se cair, corre: ele rola pra bem longe!', 'If one falls, run: it rolls a long way!')),
  waits(9, (j) => j.load === 'caixa', T('É leve, é urgente e não é da tua conta.', 'Light, urgent and none of your business.')),
  waits(9, (j) => j.load === 'remedio', T('É remédio! Voa, mas voa com jeito.', "It's medicine! Fly, but fly gently.")),
  waits(9, (j) => j.load === 'caixaPeixe' || j.load === 'pirarucu', T('Tava nadando agorinha. Respeita!', 'It was swimming a minute ago. Respect!')),
  waits(9, (j) => j.load === 'bodo', T('Não conversa com o bodó, ele se apega.', "Don't talk to the bodó, he gets attached.")),
  waits(9, (j) => j.load === 'tacaca', T('Na curva, devagar. Na reta, também.', 'Slow in the corners. And on the straights.')),
  waits(9, (j) => j.load === 'piracui', T('Eu contei os bolinhos, viu? Contei.', 'I counted those fritters, you know.')),
  waits(9, (j) => j.load === 'flau', T('Isso derrete mais ligeiro que salário!', 'This melts faster than a pay cheque!')),
  waits(9, (j) => j.load === 'caboquinho', T('Não abre! Eu sei que dá vontade.', "Don't open it! I know you want to.")),
  waits(9, (j) => j.load === 'gelo', T('Já tá virando água enquanto eu falo!', "It's turning to water as I speak!")),
  waits(9, (j) => j.load === 'acai', T('Sem tampa e com fé. Boa sorte!', 'No lid, just faith. Good luck!')),
  waits(9, (j) => j.load === 'pacova', T('Deita o cacho de lado, que ele dorme.', 'Lay the bunch on its side, it naps.')),
  waits(9, (j) => j.load === 'farinha', T('Se furar o saco, é só seguir o rastro.', 'If the sack leaks, follow the trail.')),
  waits(9, (j) => j.load === 'frutas', T('Tucumã embaixo, cupuaçu em cima!', 'Tucumã at the bottom, cupuaçu on top!')),
  waits(9, (j) => j.load === 'galao', T('Vinte litros cada. Boa sorte, coluna!', 'Twenty litres each. Good luck, back!'), T('Redondo assim, se cair não para mais!', "Round as it is, it won't stop if it falls!")),
  waits(9, (j) => j.load === 'engradado', T('São vinte e quatro. Eu contei. Eles também.', 'Twenty-four. I counted. So will they.'), T('É dos clientes! Pra ti tem guaraná.', "It's for the customers! You get guaraná.")),
  waits(9, (j) => j.load === 'verdura', T('Colhi agorinha. Tem orvalho e tem grilo.', 'Just picked. Comes with dew and a cricket.')),
  waits(9, (j) => j.load === 'castanha', T('Pesa, né? E olha que eu já comi metade.', "Heavy, eh? And I've eaten half already.")),
  waits(9, (j) => j.load === 'mala', T('Não senta em cima! O zíper é de fé.', "Don't sit on it! That zip runs on faith.")),
  waits(9, (j) => j.load === 'tamborBatucada' || j.load === 'tamborMarujada', T('Amarra bem, que esse dança sozinho!', 'Tie it down, this one dances by itself!')),
  waits(9, (j) => j.load === 'tv', T('Tá boa! Só não olha torto pra ela.', "It works! Just don't look at it funny.")),
  waits(9, (j) => j.load === 'caixaSom', T('Testei ontem. A ilha toda ouviu.', 'I tested it yesterday. The whole island heard.')),
  waits(9, (j) => j.load === 'cama', T('Desmontar pra quê? Tá até arrumada!', 'Why take it apart? The bed is made!')),
  waits(9, (j) => j.kind === 'move', T('Cuidado com tudo! Menos com a balança.', 'Careful with it all! Except the scales.')),
  waits(9, (j) => j.kind === 'float', T('É mais cola que isopor. Vai com Deus!', 'More glue than foam. Go with God!')),
  waits(9, (j) => j.kind === 'boi', T('Leva ele com carinho. Ele sente.', 'Take him gently. He can tell.')),
];

/** The customer sees it coming. */
export const AWAITED: Rule<Wait>[] = [
  waits(3, (j) => !j.late, T('É aqui! Aqui, ó!', "It's here! Right here!"), T('Olha {ele|ela} aí! Eu falei que vinha!', 'There {he|she} is! I told you {he|she} would come!')),
  waits(12, (j) => j.late, T('Até que enfim, criatura!', 'At long last, you creature!'), T('Eu já ia te buscar de canoa!', 'I was about to fetch you by canoe!')),
  waits(6, (j) => j.kind === 'gas' && !j.late, T('O fogão tá te esperando, maninh{o|a}!', 'The stove is waiting for you, friend!')),
  waits(6, (j) => j.load === 'galao' && !j.late, T('Água! Até a planta já tava pedindo!', 'Water! Even the plant was begging!')),
  waits(6, (j) => j.load === 'engradado' && !j.late, T('Chegou a grade! Avisa a rua toda!', 'The crate is here! Tell the whole street!')),
  waits(6, (j) => j.keep === 'hot' && !j.late, T('Tô sentindo o cheiro! Encosta!', 'I can smell it! Pull up!')),
  waits(6, (j) => j.keep === 'cold' && !j.late, T('Ligeiro, antes que vire suco!', 'Quick, before it turns to juice!')),
  waits(6, (j) => j.keep === 'fresh' && j.kind === 'fish' && !j.late, T('A panela já tá no fogo!', 'The pot is already on the fire!')),
  waits(6, (j) => j.load === 'remedio' && !j.late, T('É o remédio! Abre caminho!', "It's the medicine! Make way!")),
  waits(6, (j) => j.kind === 'move' && !j.late, T('Minha vida inteira aí em cima! Devagar!', 'My whole life is up there! Slowly!')),
  waits(9, (j) => j.kind === 'float', T('Abre o portão! Lá vem ela!', 'Open the gates! Here she comes!')),
];

/** One stop of several is served. */
export const SERVED = {
  good: [T('Valeu, maninh{o|a}! Vai com Deus!', 'Thanks, friend! Go with God!'), T('Chibata! Agora corre pro próximo!', 'Lovely! Now run to the next one!'), T('Certinho! Quer levar um tucumã?', 'Spot on! Fancy a tucumã?')],
  bad: [T('Cadê o meu?! Olha já...', "Where's mine?! Well, well..."), T('Veio faltando, parente!', "There's some missing, cousin!")],
};

/** Brazilians say "xis" for the camera; the local sandwich starts with one. */
export const SNAP = [T('Diz “x-caboquinho”!', 'Say “x-caboquinho”!'), T('Mais uma! Eu pisquei.', 'One more! I blinked.'), T('Sai da frente, Arnaldo!', 'Get out of the way, Arnaldo!')];

/** Passengers who had enough. */
export const BAIL = [T('Chega! O resto eu vou de canoa!', "Enough! I'll do the rest by canoe!"), T('Me deixa aqui, que eu amo a vida!', 'Let me off here, I love my life!')];
