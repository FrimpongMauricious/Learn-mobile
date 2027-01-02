import { NavigatorScreenParams } from '@react-navigation/native';
import { Deck, Question, ScoredQuizAnswer } from '../types';

export type AuthStackParamList = {
  Login: undefined;
  Register: undefined;
};

export type LibraryStackParamList = {
  Library: undefined;
  DeckDetail: { deck: Deck };
  Quiz: { deckId: string; questions: Question[] };
  RegenerateQuestions: { deck: Deck };
  QuizResult: {
    questions: Question[];
    /** Per-question results; the score, percentage and breakdown are all derived from these. */
    answers: ScoredQuizAnswer[];
  };
};

/** Every battle screen after Home takes the id of the battle it shows. */
export type BattleStackParamList = {
  /** notice: a one-off hint, e.g. after a rematch "join the host's new code". */
  BattleHome: { notice?: string } | undefined;
  BattleLobby: { battleId: string };
  BattleCountdown: { battleId: string };
  BattleQuestion: { battleId: string };
  BattleRound: { battleId: string };
  BattlePodium: { battleId: string };
  BattleReview: { battleId: string };
};

/** Full-screen game screens: no tab bar, no swipe-back, Android back asks to confirm. */
export const BATTLE_GAME_ROUTES: ReadonlySet<string> = new Set([
  'BattleCountdown',
  'BattleQuestion',
  'BattleRound',
  'BattlePodium',
]);

export type AppTabParamList = {
  LibraryTab: NavigatorScreenParams<LibraryStackParamList>;
  Battle: NavigatorScreenParams<BattleStackParamList>;
  Upload: undefined;
  /** focus "plan": scroll to the "Your plan" card (e.g. from the quota limit sheet). */
  Profile: { focus?: 'plan' } | undefined;
};
