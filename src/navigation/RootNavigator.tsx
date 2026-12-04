import { useEffect, useRef } from 'react';
import { AppState } from 'react-native';
import {
  NavigationContainer,
  createNavigationContainerRef,
} from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { colors } from '../constants/theme';
import { LicenseActivationScreen } from '../screens/auth/LicenseActivationScreen';
import { PinLockScreen } from '../screens/auth/PinLockScreen';
import { SplashScreen } from '../screens/auth/SplashScreen';
import { CashierScreen } from '../screens/cashier/CashierScreen';
import CustomerDetailScreen from '../screens/customers/CustomerDetailScreen';
import CustomerListScreen from '../screens/customers/CustomerListScreen';
import CategoryManagerScreen from '../screens/products/CategoryManagerScreen';
import ProductFormScreen from '../screens/products/ProductFormScreen';
import TransactionDetailScreen from '../screens/reports/TransactionDetailScreen';
import TransactionHistoryScreen from '../screens/reports/TransactionHistoryScreen';
import BackupRestoreScreen from '../screens/settings/BackupRestoreScreen';
import PrinterSettingsScreen from '../screens/settings/PrinterSettingsScreen';
import { useSettingsStore } from '../store/useSettingsStore';
import { MainTabNavigator } from './MainTabNavigator';

export type RootStackParamList = {
  Splash: undefined;
  LicenseActivation: { fromSettings?: boolean } | undefined;
  PinLock: { returnBack?: boolean } | undefined;
  MainTabs: undefined;
  Cashier: undefined;
  ProductForm: { productId?: number } | undefined;
  CategoryManager: undefined;
  CustomerList: undefined;
  CustomerDetail: { customerId: number };
  TransactionHistory: undefined;
  TransactionDetail: { transactionId: number };
  PrinterSettings: undefined;
  BackupRestore: undefined;
};

const PIN_IDLE_RELOCK_MS = 15_000;
const AUTH_EXEMPT_ROUTES = new Set<string>(['Splash', 'LicenseActivation', 'PinLock']);

const Stack = createNativeStackNavigator<RootStackParamList>();
const navigationRef = createNavigationContainerRef<RootStackParamList>();

export function RootNavigator() {
  const appStateRef = useRef<string>(AppState.currentState ?? 'active');
  const backgroundedAtRef = useRef<number | null>(null);

  useEffect(() => {
    const subscription = AppState.addEventListener('change', (nextState) => {
      const prevState = appStateRef.current;
      appStateRef.current = nextState;

      if (nextState === 'background' || nextState === 'inactive') {
        if (backgroundedAtRef.current === null) {
          backgroundedAtRef.current = Date.now();
        }
        return;
      }

      if (nextState === 'active' && (prevState === 'background' || prevState === 'inactive')) {
        const backgroundedAt = backgroundedAtRef.current;
        backgroundedAtRef.current = null;

        if (backgroundedAt === null) return;
        const idleDuration = Date.now() - backgroundedAt;
        if (idleDuration < PIN_IDLE_RELOCK_MS) return;

        const settings = useSettingsStore.getState().settings;
        if (!settings || settings.pin_enabled !== 1 || !settings.pin_hash) return;
        if (!navigationRef.isReady()) return;

        const currentRoute = navigationRef.getCurrentRoute()?.name;
        if (!currentRoute || AUTH_EXEMPT_ROUTES.has(currentRoute)) return;

        navigationRef.navigate('PinLock', { returnBack: true });
      }
    });

    return () => {
      subscription.remove();
    };
  }, []);

  return (
    <NavigationContainer ref={navigationRef}>
      <Stack.Navigator
        initialRouteName="Splash"
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: colors.canvas },
        }}
      >
        <Stack.Screen name="Splash" component={SplashScreen} />
        <Stack.Screen name="LicenseActivation" component={LicenseActivationScreen} />
        <Stack.Screen
          name="PinLock"
          component={PinLockScreen}
          options={{ gestureEnabled: false }}
        />
        <Stack.Screen name="MainTabs" component={MainTabNavigator} />
        <Stack.Screen name="Cashier" component={CashierScreen} />
        <Stack.Screen name="ProductForm" component={ProductFormScreen} />
        <Stack.Screen name="CategoryManager" component={CategoryManagerScreen} />
        <Stack.Screen name="CustomerList" component={CustomerListScreen} />
        <Stack.Screen name="CustomerDetail" component={CustomerDetailScreen} />
        <Stack.Screen name="TransactionHistory" component={TransactionHistoryScreen} />
        <Stack.Screen name="TransactionDetail" component={TransactionDetailScreen} />
        <Stack.Screen name="PrinterSettings" component={PrinterSettingsScreen} />
        <Stack.Screen name="BackupRestore" component={BackupRestoreScreen} />
      </Stack.Navigator>
    </NavigationContainer>
  );
}
