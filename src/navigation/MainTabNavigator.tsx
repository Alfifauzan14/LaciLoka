import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Ionicons } from '@expo/vector-icons';
import { colors, radius, spacing, touchTarget, typography } from '../constants/theme';
import DashboardScreen from '../screens/dashboard/DashboardScreen';
import ProductListScreen from '../screens/products/ProductListScreen';
import ReportScreen from '../screens/reports/ReportScreen';
import SettingsScreen from '../screens/settings/SettingsScreen';
import type { RootStackParamList } from './RootNavigator';

export type MainTabParamList = {
  Dashboard: undefined;
  Produk: { filterLowStock?: boolean } | undefined;
  KasirTrigger: undefined;
  Laporan: undefined;
  Pengaturan: undefined;
};

const Tab = createBottomTabNavigator<MainTabParamList>();

function KasirPlaceholder() {
  return null;
}

function KasirTabButton() {
  const rootNavigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();

  return (
    <Pressable
      onPress={() => rootNavigation.navigate('Cashier')}
      accessibilityRole="button"
      accessibilityLabel="Buka Kasir"
      testID="tab-kasir-btn"
      style={({ pressed }) => [
        styles.kasirWrapper,
        pressed && styles.kasirWrapperPressed,
      ]}
    >
      <View
        style={[
          styles.kasirCircle,
        ]}
      >
        <Ionicons name="cart" size={26} color={colors.textPrimary} />
      </View>
      <Text style={styles.kasirLabel} numberOfLines={1}>
        Kasir
      </Text>
    </Pressable>
  );
}

export function MainTabNavigator() {
  const insets = useSafeAreaInsets();
  const bottomInset = Math.max(insets.bottom, spacing.xs);

  return (
    <Tab.Navigator
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: colors.primary,
        tabBarInactiveTintColor: colors.textSecondary,
        tabBarLabelStyle: styles.tabLabel,
        tabBarItemStyle: styles.tabItem,
        tabBarStyle: [
          styles.tabBar,
          {
            height: 64 + bottomInset,
            paddingBottom: bottomInset,
          },
        ],
      }}
    >
      <Tab.Screen
        name="Dashboard"
        component={DashboardScreen}
        options={{
          title: 'Dashboard',
          tabBarIcon: ({ focused, color, size }) => (
            <Ionicons
              name={focused ? 'home' : 'home-outline'}
              size={size}
              color={color}
            />
          ),
        }}
      />
      <Tab.Screen
        name="Produk"
        component={ProductListScreen}
        options={{
          title: 'Produk',
          tabBarIcon: ({ focused, color, size }) => (
            <Ionicons
              name={focused ? 'cube' : 'cube-outline'}
              size={size}
              color={color}
            />
          ),
        }}
      />
      <Tab.Screen
        name="KasirTrigger"
        component={KasirPlaceholder}
        listeners={{
          tabPress: (e) => {
            e.preventDefault();
          },
        }}
        options={{
          title: 'Kasir',
          tabBarButton: () => <KasirTabButton />,
        }}
      />
      <Tab.Screen
        name="Laporan"
        component={ReportScreen}
        options={{
          title: 'Laporan',
          tabBarIcon: ({ focused, color, size }) => (
            <Ionicons
              name={focused ? 'bar-chart' : 'bar-chart-outline'}
              size={size}
              color={color}
            />
          ),
        }}
      />
      <Tab.Screen
        name="Pengaturan"
        component={SettingsScreen}
        options={{
          title: 'Pengaturan',
          tabBarIcon: ({ focused, color, size }) => (
            <Ionicons
              name={focused ? 'settings' : 'settings-outline'}
              size={size}
              color={color}
            />
          ),
        }}
      />
    </Tab.Navigator>
  );
}

const styles = StyleSheet.create({
  tabBar: {
    backgroundColor: colors.card,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    paddingTop: spacing.xs,
    elevation: 0,
  },
  tabItem: {
    minHeight: touchTarget.minHeight,
    justifyContent: 'center',
  },
  tabLabel: {
    ...typography.caption,
  },
  kasirWrapper: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'flex-end',
    minHeight: touchTarget.minHeight,
    paddingBottom: 2,
  },
  kasirWrapperPressed: {
    opacity: 0.85,
  },
  kasirCircle: {
    width: 56,
    height: 56,
    borderRadius: radius.pill,
    backgroundColor: colors.accent,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: -22,
    borderWidth: 3,
    borderColor: colors.card,
  },
  kasirLabel: {
    ...typography.caption,
    fontWeight: '700',
    color: colors.warningText,
    marginTop: 2,
  },
});
