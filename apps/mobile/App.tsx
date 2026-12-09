import {I18nManager, StatusBar} from 'react-native';
import {DefaultTheme, NavigationContainer} from '@react-navigation/native';
import {createBottomTabNavigator} from '@react-navigation/bottom-tabs';
import {createNativeStackNavigator} from '@react-navigation/native-stack';
import {SafeAreaProvider} from 'react-native-safe-area-context';

import {AppIcon} from './components/app-icon';
import EntryScreen from './screens/EntryScreen';
import RoomScreen from './screens/RoomScreen';
import StudentHomeScreen from './screens/student/HomeScreen';
import StudentQuranScreen from './screens/student/QuranScreen';
import StudentJourneyScreen from './screens/student/JourneyScreen';
import StudentCommunicationScreen from './screens/student/CommunicationScreen';
import StudentProfileScreen from './screens/student/ProfileScreen';
import StudentClassroomsScreen from './screens/student/ClassroomsScreen';
import TeacherHomeScreen from './screens/teacher/HomeScreen';
import TeacherStudentsScreen from './screens/teacher/StudentsScreen';
import TeacherClassroomsScreen from './screens/teacher/ClassroomsScreen';
import TeacherRecitationsScreen from './screens/teacher/RecitationsScreen';
import TeacherProfileScreen from './screens/teacher/ProfileScreen';
import TeacherTasksScreen from './screens/teacher/TasksScreen';

import type {RootStackParamList, StudentTabParamList, TeacherTabParamList} from './navigation/types';

I18nManager.allowRTL(true);
I18nManager.forceRTL(true);

const RootStack = createNativeStackNavigator<RootStackParamList>();
const StudentTab = createBottomTabNavigator<StudentTabParamList>();
const TeacherTab = createBottomTabNavigator<TeacherTabParamList>();

const COLORS = {
  emerald: '#087C68',
  muted: '#75847E',
  border: '#E2ECE7',
  white: '#FFFFFF',
};

const navigationTheme = {
  ...DefaultTheme,
  colors: {
    ...DefaultTheme.colors,
    background: '#FFFFFF',
    card: '#FFFFFF',
    primary: COLORS.emerald,
  },
};

function StudentTabs() {
  return (
    <StudentTab.Navigator
      initialRouteName="Home"
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: COLORS.emerald,
        tabBarInactiveTintColor: COLORS.muted,
        tabBarStyle: {
          backgroundColor: COLORS.white,
          borderTopColor: COLORS.border,
          borderTopWidth: 1,
          height: 68,
          paddingTop: 6,
          paddingBottom: 8,
          elevation: 10,
        },
        tabBarLabelStyle: {fontSize: 10, fontWeight: '700', marginTop: 1},
      }}>
      <StudentTab.Screen name="Home" component={StudentHomeScreen} options={{
        title: 'الرئيسية', tabBarLabel: 'الرئيسية',
        tabBarIcon: ({color}) => <AppIcon name="home" color={color} size={21} />,
      }} />
      <StudentTab.Screen name="Quran" component={StudentQuranScreen} options={{
        title: 'القرآن', tabBarLabel: 'القرآن',
        tabBarIcon: ({color}) => <AppIcon name="book" color={color} size={21} />,
      }} />
      <StudentTab.Screen name="Journey" component={StudentJourneyScreen} options={{
        title: 'رحلتي', tabBarLabel: 'رحلتي',
        tabBarIcon: ({color}) => <AppIcon name="mapPin" color={color} size={21} />,
      }} />
      <StudentTab.Screen name="Communication" component={StudentCommunicationScreen} options={{
        title: 'التواصل', tabBarLabel: 'التواصل',
        tabBarIcon: ({color}) => <AppIcon name="message" color={color} size={21} />,
      }} />
      <StudentTab.Screen name="Profile" component={StudentProfileScreen} options={{
        title: 'حسابي', tabBarLabel: 'حسابي',
        tabBarIcon: ({color}) => <AppIcon name="user" color={color} size={21} />,
      }} />
      <StudentTab.Screen name="Classrooms" component={StudentClassroomsScreen} options={{
        tabBarButton: () => null,
      }} />
    </StudentTab.Navigator>
  );
}

function TeacherTabs() {
  return (
    <TeacherTab.Navigator
      initialRouteName="Home"
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: COLORS.emerald,
        tabBarInactiveTintColor: COLORS.muted,
        tabBarStyle: {
          backgroundColor: COLORS.white,
          borderTopColor: COLORS.border,
          borderTopWidth: 1,
          height: 66,
          paddingTop: 7,
          paddingBottom: 8,
          elevation: 10,
        },
        tabBarLabelStyle: {fontSize: 10, fontWeight: '700', marginTop: 1},
      }}>
      <TeacherTab.Screen name="Home" component={TeacherHomeScreen} options={{
        title: 'الرئيسية', tabBarLabel: 'الرئيسية',
        tabBarIcon: ({color}) => <AppIcon name="home" color={color} size={21} />,
      }} />
      <TeacherTab.Screen name="Students" component={TeacherStudentsScreen} options={{
        title: 'الطلاب', tabBarLabel: 'الطلاب',
        tabBarIcon: ({color}) => <AppIcon name="users" color={color} size={21} />,
      }} />
      <TeacherTab.Screen name="Classrooms" component={TeacherClassroomsScreen} options={{
        title: 'الحلقات', tabBarLabel: 'الحلقات',
        tabBarIcon: ({color}) => <AppIcon name="book" color={color} size={21} />,
      }} />
      <TeacherTab.Screen name="Recitations" component={TeacherRecitationsScreen} options={{
        title: 'التسميع', tabBarLabel: 'التسميع',
        tabBarIcon: ({color}) => <AppIcon name="mic" color={color} size={21} />,
      }} />
      <TeacherTab.Screen name="Profile" component={TeacherProfileScreen} options={{
        title: 'حسابي', tabBarLabel: 'حسابي',
        tabBarIcon: ({color}) => <AppIcon name="user" color={color} size={21} />,
      }} />
      <TeacherTab.Screen name="Tasks" component={TeacherTasksScreen} options={{
        tabBarButton: () => null,
      }} />
    </TeacherTab.Navigator>
  );
}

export default function App() {
  return (
    <SafeAreaProvider>
      <StatusBar barStyle="dark-content" backgroundColor="#FFFFFF" />
      <NavigationContainer theme={navigationTheme}>
        <RootStack.Navigator initialRouteName="Entry" screenOptions={{
          headerShown: false,
          contentStyle: {backgroundColor: '#FFFFFF'},
          animation: 'fade',
        }}>
          <RootStack.Screen name="Entry" component={EntryScreen} />
          <RootStack.Screen name="Student" component={StudentTabs} />
          <RootStack.Screen name="Teacher" component={TeacherTabs} />
          <RootStack.Screen name="Room" component={RoomScreen} />
        </RootStack.Navigator>
      </NavigationContainer>
    </SafeAreaProvider>
  );
}
