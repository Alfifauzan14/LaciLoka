import { Text, type StyleProp, type TextProps, type TextStyle } from 'react-native';
import { tabularNumsStyle } from '../../constants/theme';
import { formatRupiah } from '../../utils/currency';

export interface CurrencyTextProps extends Omit<TextProps, 'children' | 'style'> {
  amount: number;
  withPrefix?: boolean;
  style?: StyleProp<TextStyle>;
}

export function CurrencyText({
  amount,
  withPrefix = true,
  style,
  ...rest
}: CurrencyTextProps) {
  return (
    <Text {...rest} style={[tabularNumsStyle, style]}>
      {formatRupiah(amount, withPrefix)}
    </Text>
  );
}
