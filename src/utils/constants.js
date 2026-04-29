export const STOCKFISH_URL = '/stockfish/stockfish.js';

export const PIECE_UNICODE = {
  p: '♟', n: '♞', b: '♝',
  r: '♜', q: '♛', k: '♚',
};

export const PIECE_VALUE = { p: 1, n: 3, b: 3, r: 5, q: 9 };
export const PIECE_NAME = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king' };
export const CAPTURED_ORDER = ['q', 'r', 'b', 'n', 'p'];

export const FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];
export const RANKS = [8, 7, 6, 5, 4, 3, 2, 1];

export const ANALYSIS_DEPTH = 14;
export const ANALYSIS_MULTIPV = 3;
export const MAX_CP_LOSS = 1500;
export const MATE_CP = 100000;

export const OPPONENTS = [
  { name: 'Beatriz',  elo: 800  },
  { name: 'Carlos',   elo: 1000 },
  { name: 'Diana',    elo: 1200 },
  { name: 'Eduardo',  elo: 1400 },
  { name: 'Fernanda', elo: 1600 },
  { name: 'Gonzalo',  elo: 1800 },
  { name: 'Helena',   elo: 2000 },
];

export function opponentIndexForElo(elo) {
  let best = 0;
  let bestDist = Infinity;
  for (let i = 0; i < OPPONENTS.length; i++) {
    const d = Math.abs(OPPONENTS[i].elo - elo);
    if (d < bestDist) { bestDist = d; best = i; }
  }
  return best;
}

export const LANGUAGE_FLAGS = {
  'en-US': '🇺🇸',
  'es-ES': '🇪🇸',
  'fr-FR': '🇫🇷',
  'de-DE': '🇩🇪',
  'it-IT': '🇮🇹',
  'pt-BR': '🇧🇷',
};

export const LANGUAGES = {
  'en-US': {
    name: 'English (US)',
    digits: { one:'1', two:'2', three:'3', four:'4', five:'5', six:'6', seven:'7', eight:'8',
              to:'2', too:'2', tree:'3', for:'4', fore:'4', ate:'8' },
    letters: { alpha:'a', bravo:'b', charlie:'c', delta:'d', echo:'e', foxtrot:'f', fox:'f',
               golf:'g', hotel:'h' },
    promote: { queen:'q', rook:'r', bishop:'b', knight:'n', night:'n', horse:'n' },
    msgListening: 'Listening…',
    msgInvalid:   'Invalid move: ',
    msgHeard:     'Heard: ',
    msgNoMove:    "Couldn't parse move.",
    msgPromptPromote: 'Say queen, rook, bishop, or knight.',
  },
  'es-ES': {
    name: 'Español',
    digits: { uno:'1', dos:'2', tres:'3', cuatro:'4', cinco:'5', seis:'6', siete:'7', ocho:'8' },
    letters: {},
    promote: { dama:'q', reina:'q', torre:'r', alfil:'b', caballo:'n' },
    msgListening: 'Escuchando…',
    msgInvalid:   'Jugada inválida: ',
    msgHeard:     'Escuché: ',
    msgNoMove:    'No entendí la jugada.',
    msgPromptPromote: 'Di dama, torre, alfil o caballo.',
  },
  'fr-FR': {
    name: 'Français',
    digits: { un:'1', deux:'2', trois:'3', quatre:'4', cinq:'5', six:'6', sept:'7', huit:'8' },
    letters: {},
    promote: { dame:'q', reine:'q', tour:'r', fou:'b', cavalier:'n' },
    msgListening: 'Écoute…',
    msgInvalid:   'Coup invalide : ',
    msgHeard:     'Entendu : ',
    msgNoMove:    "Je n'ai pas compris le coup.",
    msgPromptPromote: 'Dites dame, tour, fou ou cavalier.',
  },
  'de-DE': {
    name: 'Deutsch',
    digits: { eins:'1', zwei:'2', drei:'3', vier:'4', fuenf:'5', sechs:'6', sieben:'7', acht:'8' },
    letters: {},
    promote: { dame:'q', koenigin:'q', turm:'r', laeufer:'b', springer:'n', pferd:'n' },
    msgListening: 'Höre zu…',
    msgInvalid:   'Ungültiger Zug: ',
    msgHeard:     'Gehört: ',
    msgNoMove:    'Zug nicht verstanden.',
    msgPromptPromote: 'Sage Dame, Turm, Läufer oder Springer.',
  },
  'it-IT': {
    name: 'Italiano',
    digits: { uno:'1', due:'2', tre:'3', quattro:'4', cinque:'5', sei:'6', sette:'7', otto:'8' },
    letters: {},
    promote: { donna:'q', regina:'q', torre:'r', alfiere:'b', cavallo:'n' },
    msgListening: 'Ascolto…',
    msgInvalid:   'Mossa non valida: ',
    msgHeard:     'Sentito: ',
    msgNoMove:    'Non ho capito la mossa.',
    msgPromptPromote: 'Di\' donna, torre, alfiere o cavallo.',
  },
  'pt-BR': {
    name: 'Português',
    digits: { um:'1', dois:'2', tres:'3', quatro:'4', cinco:'5', seis:'6', sete:'7', oito:'8' },
    letters: {},
    promote: { dama:'q', rainha:'q', torre:'r', bispo:'b', cavalo:'n' },
    msgListening: 'Ouvindo…',
    msgInvalid:   'Jogada inválida: ',
    msgHeard:     'Ouvi: ',
    msgNoMove:    'Não entendi a jogada.',
    msgPromptPromote: 'Diga dama, torre, bispo ou cavalo.',
  },
};

export const DEFAULT_LANG = 'en-US';
