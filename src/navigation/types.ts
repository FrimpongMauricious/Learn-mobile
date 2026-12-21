import { NavigatorScreenParams } from '@react-navigation/native';
import { Deck, Question, ScoredQuizAnswer } from '../types';

export type AuthStackParamList = {
  Login: undefined;
  Register: undefined;
};

export type LibraryStackParamList = {
  Library: undefined;
  DeckDetail: { deck: Deck };
  Quiz: { deckId: number; questions: Question[] };
  QuizResult: {
    questions: Question[];
    /** Per-question results; the score, percentage and breakdown are all derived from these. */
    answers: ScoredQuizAnswer[];
  };
};

export type AppTabParamList = {
  LibraryTab: NavigatorScreenParams<LibraryStackParamList>;
  Upload: undefined;
  Profile: undefined;
};
