import React from 'react';
import { NavigationContainer } from '@react-navigation/native';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { StatusBar } from 'expo-status-bar';
import { AppProvider, useApp } from './src/context/AppContext';
import { AccountScreen } from './src/screens/AccountScreen';
import { CatalogueScreen } from './src/screens/CatalogueScreen';
import { CheckoutScreen } from './src/screens/CheckoutScreen';
import { HomeScreen } from './src/screens/HomeScreen';
import { OrdersScreen } from './src/screens/OrdersScreen';
import { ProductDetailScreen } from './src/screens/ProductDetailScreen';
import { COLORS } from './src/services/api';

const Tab = createBottomTabNavigator();
const HomeStack = createNativeStackNavigator();

function HomeStackNavigator() {
  return (
    <HomeStack.Navigator screenOptions={{ headerStyle: { backgroundColor: COLORS.ivory }, headerTintColor: COLORS.espresso }}>
      <HomeStack.Screen name="Home" component={HomeScreen} options={{ title: 'PrimeCut Reserve' }} />
      <HomeStack.Screen name="Catalogue" component={CatalogueScreen} options={{ title: 'Meats & Cuts' }} />
      <HomeStack.Screen name="ProductDetail" component={ProductDetailScreen} options={{ title: 'Customize Cut' }} />
    </HomeStack.Navigator>
  );
}

function RootTabs() {
  const { cart } = useApp();
  return (
    <Tab.Navigator
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: COLORS.burgundy,
        tabBarInactiveTintColor: COLORS.muted,
        tabBarStyle: { backgroundColor: '#FFF', borderTopColor: COLORS.border },
      }}
    >
      <Tab.Screen name="HomeTab" component={HomeStackNavigator} options={{ title: 'Explore' }} />
      <Tab.Screen
        name="BasketTab"
        component={CheckoutScreen}
        options={{ title: 'Basket', tabBarBadge: cart.length > 0 ? cart.length : undefined }}
      />
      <Tab.Screen name="OrdersTab" component={OrdersScreen} options={{ title: 'Orders' }} />
      <Tab.Screen name="AccountTab" component={AccountScreen} options={{ title: 'Account' }} />
    </Tab.Navigator>
  );
}

export default function App() {
  return (
    <AppProvider>
      <NavigationContainer>
        <StatusBar style="dark" />
        <RootTabs />
      </NavigationContainer>
    </AppProvider>
  );
}
