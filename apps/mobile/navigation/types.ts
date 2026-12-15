export type RootStackParamList = {
  Entry: undefined;
  SignIn: undefined;
  SignUp: undefined;
  DesignPreview: undefined;
  AccountSetup: undefined;
  Pending: undefined;
  TalentReview: undefined;
  Unavailable: undefined;
  Student: undefined;
  Teacher: undefined;
  Admin: undefined;
  Room: undefined;
};

export type StudentTabParamList = {
  Home: undefined;
  Quran: undefined;
  Journey: undefined;
  Communication: { classroomId?: string } | undefined;
  Profile: undefined;
  Classrooms: undefined;
  TalentDiscovery: undefined;
};

export type TeacherTabParamList = {
  Home: undefined;
  Students: undefined;
  Classrooms: undefined;
  Communication: { classroomId?: string } | undefined;
  Recitations: undefined;
  Profile: undefined;
  Tasks: undefined;
};
