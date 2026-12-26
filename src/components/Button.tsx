import { ActivityIndicator, Pressable, StyleSheet, Text, type StyleProp, type ViewStyle } from 'react-native';

import { colors, type as text } from '../theme';

type Props = {
  label: string;
  onPress: () => void;
  /** sign: the main action. black: the main action on yellow. line: anything else. */
  look?: 'sign' | 'black' | 'line' | 'lineOnBlack';
  large?: boolean;
  disabled?: boolean;
  busy?: boolean;
  style?: StyleProp<ViewStyle>;
};

const looks = {
  sign: { background: colors.sign, border: colors.sign, text: colors.black },
  black: { background: colors.black, border: colors.black, text: colors.white },
  line: { background: 'transparent', border: colors.black, text: colors.black },
  lineOnBlack: { background: 'transparent', border: colors.white, text: colors.white },
};

export function Button({ label, onPress, look = 'sign', large, disabled, busy, style }: Props) {
  const c = looks[look];
  const off = disabled || busy;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: !!off, busy: !!busy }}
      disabled={off}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        { backgroundColor: c.background, borderColor: c.border },
        large && styles.large,
        disabled && styles.disabled,
        pressed && styles.pressed,
        style,
      ]}
    >
      {busy && <ActivityIndicator color={c.text} />}
      <Text style={[large ? text.heading : text.strong, styles.label, { color: disabled ? colors.grey : c.text }]}>
        {label}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    minHeight: 60,
    paddingHorizontal: 20,
    paddingVertical: 12,
    borderRadius: 14,
    borderWidth: 3,
    flexDirection: 'row',
    gap: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  large: { minHeight: 84 },
  disabled: { backgroundColor: '#E4E4E4', borderColor: '#E4E4E4' },
  pressed: { opacity: 0.7 },
  label: { textAlign: 'center', flexShrink: 1 },
});
