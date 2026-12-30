import type {ImmersionReplay} from './services/immersionReplay';
import {EverydayVocabularyScreen} from './components/EverydayVocabularyScreen';
import {supportsEnglishCourses} from './content/courseCatalog';
import {EnglishListeningScreen} from './components/EnglishListeningScreen';
import {JapaneseCourseScreen} from './components/JapaneseCourseScreen';
import { useState, useEffect, useCallback, lazy, Suspense } from "react";
import { CoursePracticeScreen } from "./components/CoursePracticeScreen";
import { StudyScreen } from "./components/StudyScreen";
import { ReviewScreen } from "./components/ReviewScreen";
import { CardListScreen } from "./components/CardListScreen";
import { AddCardScreen } from "./components/AddCardScreen";
import { ChatCardDraftDialog, ChatCardNotice } from "./components/ChatCardDraftDialog";
import { useChatCardImport } from "./services/useChatCardImport";
import { useChatgptConnection } from "./services/useChatgptConnection";
import { ChatgptConnectionDialog } from "./components/ChatgptConnectionDialog";
import { ExplainScreen } from "./components/ExplainScreen";
import { DrillScreen } from "./components/DrillScreen";
import { EnglishPracticeScreen } from "./components/EnglishPracticeScreen";
import { HomeScreen } from "./components/HomeScreen";
import { SettingsScreen } from "./components/SettingsScreen";
import { ProfileScreen } from "./components/ProfileScreen";
import { LanguagePicker } from "./components/LanguagePicker";
import { AppShell } from "./components/AppShell";
import { LoginScreen } from "./components/LoginScreen";
import { LessonsScreen } from "./components/LessonsScreen";
import { VocabularyScreen } from "./components/VocabularyScreen";
import { AssessmentScreen } from "./components/AssessmentScreen";
import { DeckCardsScreen } from "./components/DeckCardsScreen";
import { ImportScreen } from "./components/ImportScreen";
import { isLoggedIn, clearAuth, devLogin, isDevMode, getStoredUser } from "./services/auth";
import { initSettings, clearSettingsCache, type LearningSettings } from "./services/settings";
import { currentStudyOwner, scheduleStudySync } from "./services/studySync";
import { cancelDailyNotification } from "./services/notifications";
import { getDailyPair } from "./content/dailyPhrases";
import { InterfaceLanguageProvider, useInterfaceLanguage } from "./services/interfaceLanguage";
import type { Card, Deck } from "./types";
import "./types";

const ImmersionScreen=lazy(()=>import('./components/ImmersionScreen').then(module=>({default:module.ImmersionScreen})));

type Screen = "immersion" | "home" | "study" | "english" | "workVocabulary" | "everydayVocabulary" | "reading" | "englishListening" | "japaneseFoundations" | "review" | "cards" | "add" | "explain" | "drill" | "settings" | "profile" | "videoImport" | "transcript" | "videoPlayer" | "lessons" | "vocabulary" | "assessment" | "deckList" | "deckCards" | "import" | "videoLearning";
const DISABLED_VIDEO_SCREENS = new Set<string>(["videoImport", "videoPlayer", "videoLearning", "transcript"]);

function isDisabledVideoScreen(screen: string): boolean {
  return DISABLED_VIDEO_SCREENS.has(screen);
}

function InitialLoadingScreen() {
  const { t } = useInterfaceLanguage();
  return <div className="screen" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', minHeight: '100vh' }}><p>{t('Loading…')}</p></div>;
}

function App() {
  const [history, setHistory] = useState<{ screen: Screen; practiceCards?: Card[]; deck?: Deck; immersionReplay?: ImmersionReplay }[]>([{ screen: "home" }]);
  const [authenticated, setAuthenticated] = useState<boolean | null>(null);
  const [pendingExplainCard, setPendingExplainCard] = useState<Card | null>(null);
  const [settings, setSettings] = useState<LearningSettings | null>(null);
  const resetAfterImportedAccountChange = useCallback(() => {
    setPendingExplainCard(null); setHistory([{screen:'home'}]); setSettings(null);
    clearSettingsCache();
    const loggedIn=isLoggedIn(), nextOwner=currentStudyOwner();
    setAuthenticated(loggedIn);
    if(loggedIn&&nextOwner){
      void initSettings().then(value=>{if(currentStudyOwner()===nextOwner&&isLoggedIn())setSettings(value);}).catch(console.error);
      scheduleStudySync(nextOwner);
    }
  },[]);
  const chatImport = useChatCardImport(resetAfterImportedAccountChange);
  const connection = useChatgptConnection();


  const currentRoute = history[history.length - 1];
  const previousScreen = history[history.length - 2]?.screen;
  const rawScreen = currentRoute.screen;
  const screen = isDisabledVideoScreen(rawScreen) ? "home" : rawScreen;

  useEffect(() => {
    // Auth check; initialize account-scoped data only after authentication.
    if (isDevMode() && !getStoredUser()) {
      devLogin().then(() => setAuthenticated(true)).catch(console.error);
    } else {
      setAuthenticated(isLoggedIn());
    }
  }, []);

  useEffect(() => {
    if (!authenticated) { clearSettingsCache(); setSettings(null); return; }
    let active = true;
    const refresh = () => { const ownerId = currentStudyOwner(); void initSettings().then(value => { if (active && ownerId === currentStudyOwner()) setSettings(value); }).catch(console.error); };
    const reconnect = () => { scheduleStudySync(); refresh(); };
    refresh(); scheduleStudySync();
    window.addEventListener('study-sync-changed', refresh);
    window.addEventListener('online', reconnect);
    window.addEventListener('focus', reconnect);
    return () => { active = false; window.removeEventListener('study-sync-changed', refresh); window.removeEventListener('online', reconnect); window.removeEventListener('focus', reconnect); };
  }, [authenticated]);

  useEffect(() => {
    if (isDisabledVideoScreen(rawScreen)) {
      setHistory([{ screen: "home" }]);
    }
  }, [rawScreen]);

  const navigate = (to: string, options: { practiceCards?: Card[]; deck?: Deck; immersionReplay?: ImmersionReplay } = {}) => {
    if (isDisabledVideoScreen(to)) return;
    const valid = ["immersion", "home", "study", "english", "workVocabulary", "everydayVocabulary", "reading", "englishListening", "japaneseFoundations", "review", "drill", "cards", "add", "explain", "settings", "profile", "videoImport", "transcript", "videoPlayer", "lessons", "vocabulary", "assessment", "deckList", "deckCards", "import", "videoLearning"] as const;
    if ((valid as readonly string[]).includes(to)) {
      setHistory(h => {
        const last = h[h.length - 1];
        if (last.screen === to && last.practiceCards === options.practiceCards && last.deck === options.deck && last.immersionReplay === options.immersionReplay) return h;
        return [...h, { screen: to as Screen, ...options }];
      });
    }
  };

  const goBack = () => {
    setHistory(h => (h.length > 1 ? h.slice(0, -1) : h));
  };

  const handleLogin = () => {
    chatImport.bindAfterLogin();
    connection.bind();
    setAuthenticated(true);
  };

  const handleLogout = () => {
    chatImport.discard();
    connection.clear();
    void cancelDailyNotification();
    clearAuth();
    clearSettingsCache();
    setSettings(null);
    setAuthenticated(false);
    setHistory([{ screen: "home" }]);
  };

  const handleExplainCard = (card: Card) => {
    setPendingExplainCard(card);
  };

  const handleExplainSelect = (sentence: string, lang: string) => {
    localStorage.setItem("explain.initial", JSON.stringify({ sentence, lang }));
    setPendingExplainCard(null);
    navigate('explain');
  };

  if (authenticated === null) {
    return (
      <InterfaceLanguageProvider ownerId={getStoredUser()?.id}><InitialLoadingScreen /></InterfaceLanguageProvider>
    );
  }

  if (!authenticated) {
    return <InterfaceLanguageProvider><LoginScreen onLogin={handleLogin} pendingChatDraft={Boolean(chatImport.pending)} onDismissChatDraft={chatImport.discard} chatNotice={chatImport.notice ?? (connection.notice?{message:connection.notice,error:true}:null)} onCloseChatNotice={chatImport.notice?chatImport.clearNotice:connection.clear} pendingChatgptConnection={Boolean(connection.pending)} onDismissChatgptConnection={connection.clear}/></InterfaceLanguageProvider>;
  }

  const activeChatDraft = chatImport.pending?.ownerId && chatImport.pending.ownerId === getStoredUser()?.id && isLoggedIn() ? chatImport.pending : null;
  const activeConnection = connection.pending?.ownerId && connection.pending.ownerId === getStoredUser()?.id && isLoggedIn() ? connection.pending : null;
  return (
    <InterfaceLanguageProvider ownerId={getStoredUser()?.id}>
    <AppShell 
        current={screen} blocked={Boolean(activeChatDraft||activeConnection)}
        onNavigate={navigate} 
        onBack={history.length > 1 ? goBack : undefined}
        settings={settings}
        userName={getStoredUser()?.name}
      >
      {screen === "home" && <HomeScreen key={getStoredUser()?.id??"guest"} onNavigate={navigate} pair={settings ? getDailyPair(settings) : undefined} userName={getStoredUser()?.name} />}
      {screen === "english" && settings && <EnglishPracticeScreen key={`${settings.nativeLang}-${settings.secondaryLang}`} onBack={goBack} pair={getDailyPair(settings)} />}
      {screen === "immersion" && settings && <Suspense fallback={<InitialLoadingScreen/>}><ImmersionScreen key={`${getStoredUser()?.id}:${settings.nativeLang}:${settings.secondaryLang}`} pair={getDailyPair(settings)} onBack={goBack} replay={currentRoute.immersionReplay}/></Suspense> }
      {screen === "study" && <StudyScreen onReview={() => navigate('review')} onPractice={() => navigate('drill')} pair={settings?getDailyPair(settings):undefined} onNavigate={navigate}/>}
      {screen === "workVocabulary" && settings && <CoursePracticeScreen kind="work-vocabulary" pair={getDailyPair(settings)} onBack={goBack}/>}
      {screen === "everydayVocabulary" && settings && <EverydayVocabularyScreen pair={getDailyPair(settings)} onBack={goBack}/>}
      {screen === "japaneseFoundations" && settings && <JapaneseCourseScreen pair={getDailyPair(settings)} onBack={goBack}/>}
      {screen === "reading" && settings && <CoursePracticeScreen kind="reading" pair={getDailyPair(settings)} onBack={goBack}/>}
      {screen === "englishListening" && settings && <EnglishListeningScreen pair={getDailyPair(settings)} onBack={goBack}/>}
      {screen === "review" && (
        <ReviewScreen
          onExplain={handleExplainCard}
          onNavigateHome={goBack}
          backLabel={previousScreen === "study" ? 'Back to Study' : undefined}
        />
      )}
      {screen === "drill" && <DrillScreen cards={currentRoute.practiceCards} onAddCard={() => navigate('add')} onBack={history.length > 1 ? goBack : undefined} backLabel={currentRoute.practiceCards !== undefined ? 'Back to library' : previousScreen === "study" ? 'Back to Study' : 'Back to Home'} />}
      {screen === "cards" && (
        <CardListScreen key={`card-library-${getStoredUser()?.id ?? "guest"}`} onExplain={handleExplainCard} onReplayImmersion={immersionReplay=>navigate('immersion',{immersionReplay})} onPractice={cards => navigate('drill', { practiceCards: cards })} onBrowseVocabularyDecks={settings&&supportsEnglishCourses(getDailyPair(settings))?()=>navigate('everydayVocabulary'):undefined}/>
      )}
      {screen === "add" && <AddCardScreen onSave={() => navigate('cards')} onImportDraft={chatImport.acceptDraft} onOpenImmersion={()=>navigate('immersion')}/>}
      {screen === "explain" && <ExplainScreen />}
      {screen === "settings" && <SettingsScreen settings={settings} onBack={goBack} onSignOut={handleLogout} userName={getStoredUser()?.name} />}
      {screen === "profile" && <ProfileScreen onBack={goBack} />}
      {screen === "lessons" && <LessonsScreen onBack={goBack} onNavigate={navigate} />}
      {screen === "vocabulary" && <VocabularyScreen onBack={goBack} />}
      {screen === "assessment" && <AssessmentScreen onBack={goBack} />}
      {screen === "deckList" && <CardListScreen key={`deck-library-${getStoredUser()?.id ?? "guest"}`} initialView="decks" onExplain={handleExplainCard} onReplayImmersion={immersionReplay=>navigate('immersion',{immersionReplay})} onPractice={cards => navigate('drill', { practiceCards: cards })} onBrowseVocabularyDecks={settings&&supportsEnglishCourses(getDailyPair(settings))?()=>navigate('everydayVocabulary'):undefined}/>}
      {screen === "import" && (
        <ImportScreen 
          onBack={goBack}
          onComplete={() => goBack()}
        />
      )}
      {screen === "deckCards" && currentRoute.deck && (
        <DeckCardsScreen
          deck={currentRoute.deck}
          onBack={goBack}
          onReview={(cards) => {
            navigate('drill', { practiceCards: cards });
          }}
        />
      )}

      {pendingExplainCard && (
        <LanguagePicker
          card={pendingExplainCard}
          onSelect={handleExplainSelect}
          onClose={() => setPendingExplainCard(null)}
        />
      )}
    </AppShell>
    {chatImport.notice&&!activeChatDraft&&<ChatCardNotice floating notice={chatImport.notice} onClose={chatImport.clearNotice} onViewCards={()=>{chatImport.clearNotice();navigate('cards');}}/>}
    {activeConnection&&!activeChatDraft&&<ChatgptConnectionDialog key={activeConnection.request+":"+activeConnection.ownerId} request={activeConnection.request} owner={activeConnection.ownerId!} onClose={connection.clear}/>}
    {connection.notice&&!activeConnection&&<ChatCardNotice floating notice={{message:connection.notice,error:true}} onClose={connection.clear}/>}
    {activeChatDraft&&<ChatCardDraftDialog draft={activeChatDraft.draft} ownerId={activeChatDraft.ownerId!} onSave={()=>chatImport.markSaved(activeChatDraft.ownerId!)} onDismiss={chatImport.discard} notice={chatImport.notice} onCloseNotice={chatImport.clearNotice}/>}
    </InterfaceLanguageProvider>
  );
}

export default App;
