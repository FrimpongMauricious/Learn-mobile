import React from 'react';
import { BottomSheet, DeckTile } from '../../components';
import { BattleDeckRef, Deck } from '../../types';
import { levelLabel, questionsLabel } from '../../utils/format';

interface DeckPickerSheetProps {
  visible: boolean;
  decks: Deck[];
  onPick: (deck: BattleDeckRef) => void;
  onClose: () => void;
}

/** The user's decks (from DecksContext) as a bottom sheet list. */
export function DeckPickerSheet({ visible, decks, onPick, onClose }: DeckPickerSheetProps) {
  return (
    <BottomSheet
      visible={visible}
      onClose={onClose}
      actions={decks.map((deck) => ({
        id: deck.id,
        label: deck.title,
        subtitle: `${levelLabel(deck.level)} · ${questionsLabel(deck.questionCount)}`,
        leading: <DeckTile deckId={deck.id} title={deck.title} size={40} />,
        onPress: () => onPick({ id: deck.id, title: deck.title }),
      }))}
    />
  );
}
