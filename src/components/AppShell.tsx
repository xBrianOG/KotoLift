import { useInterfaceLanguage } from '../services/interfaceLanguage';
import React, { useState, useEffect, useRef, useLayoutEffect } from 'react'
import { motion, useReducedMotion, type Transition } from 'framer-motion'
import {
  LayoutDashboard,
  GraduationCap,
  Layers,
  Plus,
  BookOpen,
  Settings,
  ChevronDown,
  X,
} from 'lucide-react'

type AppShellProps = {
  current: string
  onNavigate: (to: string) => void
  onBack?: () => void
  children: React.ReactNode
  userName?: string
  blocked?: boolean
  settings?: {
    customBackground: string | null;
    glassEnabled: boolean;
    avatar: string | null;
  } | null
}

const sidebarVariants = {
  open: { width: '15rem' },
  closed: { width: '3.5rem' },
}

const textVariants = {
  open: { opacity: 1, x: 0, display: 'block' },
  closed: { opacity: 0, x: -10, display: 'none' },
}

const transitionProps: Transition = {
  type: 'tween',
  ease: 'easeOut',
  duration: 0.2,
}

const navItems = [
  { key: 'home', label: 'Dashboard', icon: LayoutDashboard },
  { key: 'study', label: 'Study', icon: GraduationCap },
  { key: 'cards', label: 'My Cards', icon: Layers },
  { key: 'add', label: 'Add Content', icon: Plus },
]

const isNavActive = (key: string, current: string) => key === 'study' ? ['study', 'immersion', 'review', 'drill', 'english', 'workVocabulary', 'everydayVocabulary', 'reading', 'englishListening', 'japaneseFoundations'].includes(current) : current === key;

const libraryItems = [
  { key: 'deckList', label: 'Decks', icon: Layers },
  { key: 'vocabulary', label: 'Vocabulary', icon: BookOpen },
]

export function AppShell({ current, onNavigate, children, userName, settings, blocked = false }: AppShellProps) {
  const { language, setLanguage, t } = useInterfaceLanguage();
  const [isCollapsed, setIsCollapsed] = useState(true)
  const [mobileOpen, setMobileOpen] = useState(false)
  
  const menuRef = useRef<HTMLButtonElement>(null)
  const closeRef = useRef<HTMLButtonElement>(null)
  const mainRef = useRef<HTMLElement>(null)
  const reduceMotion = useReducedMotion()
  const transition = reduceMotion ? { duration: 0 } : transitionProps
  const closeNavigation = () => {
    setMobileOpen(false)
    requestAnimationFrame(() => menuRef.current?.focus())
  }
  useLayoutEffect(() => {
    if (mainRef.current) mainRef.current.scrollTop = 0
  }, [current])
  useEffect(() => {
    if (!mobileOpen) return
    closeRef.current?.focus()
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setMobileOpen(false)
        requestAnimationFrame(() => menuRef.current?.focus())
      }
    }
    const desktop = window.matchMedia('(min-width: 769px)')
    const onResize = () => { if (desktop.matches) setMobileOpen(false) }
    window.addEventListener('keydown', onKey)
    desktop.addEventListener('change', onResize)
    return () => {
      window.removeEventListener('keydown', onKey)
      desktop.removeEventListener('change', onResize)
    }
  }, [mobileOpen])

  const displayName = userName || t('User')
  const userInitial = displayName.charAt(0).toUpperCase()
  const hasBg = settings?.customBackground
  const isPreset = hasBg && hasBg.startsWith('bg-')
  const mainClass = hasBg ? `main-content-minimal custom-bg ${settings?.glassEnabled?'custom-bg--glass':'custom-bg--opaque'} ${isPreset ? hasBg : ''}`.trim() : 'main-content-minimal'
  const bgStyle = hasBg && !isPreset ? { backgroundImage: `url(${hasBg})` } : undefined
  const avatar = settings?.avatar

  return (
    <div className="app-layout" inert={blocked}>
      {/* Mobile overlay */}
      <div 
        className={`sidebar-overlay ${mobileOpen ? 'open' : ''}`}
        onClick={closeNavigation}
      />
      
      {/* Sidebar */}
      <motion.aside
        id="app-navigation"
        className={`sidebar-wrapper ${mobileOpen ? 'mobile-open' : ''}`}
        initial={isCollapsed ? 'closed' : 'open'}
        animate={isCollapsed && !mobileOpen ? 'closed' : 'open'}
        variants={sidebarVariants}
        transition={transition}
        onMouseEnter={() => setIsCollapsed(false)}
        onMouseLeave={() => setIsCollapsed(true)}
        onFocus={() => setIsCollapsed(false)}
        onBlur={(event) => { if (!event.currentTarget.contains(event.relatedTarget)) setIsCollapsed(true) }}
      >
        <div className="sidebar-inner">
          {/* Logo */}
          <div className="sidebar-header-minimal">
            <img className="sidebar-logo-icon" src="/assets/sumitomo-logo-v2.webp" alt="" aria-hidden="true" />
            <motion.span 
              className="sidebar-logo-text"
              variants={textVariants}
              transition={transition}
            >
              住友勉強
            </motion.span>
            <button type="button" className="mobile-drawer-close" aria-label={t('Close navigation')} ref={closeRef} onClick={closeNavigation}><X size={20} /></button>
          </div>

          {/* Divider */}
          <div className="sidebar-divider" />

          {/* Main Nav */}
          <nav className="sidebar-nav-minimal">
            {navItems.map((item) => {
              const Icon = item.icon
              const isActive = isNavActive(item.key, current)
              return (
                <button
                  key={item.key}
                  aria-label={t(item.label)}
                  aria-current={isActive ? "page" : undefined}
                  className={`sidebar-item-minimal ${isActive ? 'active' : ''}`}
                  onClick={() => {
                    onNavigate(item.key)
                    setMobileOpen(false)
                  }}
                >
                  <Icon size={18} strokeWidth={isActive ? 2 : 1.5} />
                  <motion.span
                    className="sidebar-item-text"
                    variants={textVariants}
                    transition={transition}
                  >
                    {t(item.label)}
                  </motion.span>
                </button>
              )
            })}

            {/* Divider */}
            <div className="sidebar-divider" />

            {/* Library section */}
            {libraryItems.map((item) => {
              const Icon = item.icon
              const isActive = isNavActive(item.key, current)
              return (
                <button
                  key={item.key}
                  aria-label={t(item.label)}
                  aria-current={isActive ? "page" : undefined}
                  className={`sidebar-item-minimal ${isActive ? 'active' : ''}`}
                  onClick={() => {
                    onNavigate(item.key)
                    setMobileOpen(false)
                  }}
                >
                  <Icon size={18} strokeWidth={isActive ? 2 : 1.5} />
                  <motion.span
                    className="sidebar-item-text"
                    variants={textVariants}
                    transition={transition}
                  >
                    {t(item.label)}
                  </motion.span>
                </button>
              )
            })}
          </nav>

          {/* Bottom section */}
          <div className="sidebar-footer-minimal">
            <div className="sidebar-divider" />
            
            <button
              aria-label={t('Settings')}
              aria-current={current === "settings" ? "page" : undefined}
              className={`sidebar-item-minimal ${current === 'settings' ? 'active' : ''}`}
onClick={() => {
                    onNavigate('settings')
                    setMobileOpen(false)
                  }}
            >
              <Settings size={18} strokeWidth={1.5} />
              <motion.span
                className="sidebar-item-text"
                variants={textVariants}
                transition={transition}
              >
                {t('Settings')}
              </motion.span>
            </button>

            {/* User */}
            <button className="sidebar-user-minimal" type="button" aria-label={t('Profile')} aria-current={current === "profile" ? "page" : undefined} onClick={() => { onNavigate('profile'); setMobileOpen(false) }}>
              {avatar ? (
                <img 
                  src={avatar} 
                  alt={t('Avatar')}
                  className="sidebar-avatar-minimal"
                  style={{ width: 32, height: 32, borderRadius: '50%', objectFit: 'cover' }}
                />
              ) : (
                <div className="sidebar-avatar-minimal">{userInitial}</div>
              )}
              <motion.div
                className="sidebar-user-info-minimal"
                variants={textVariants}
                transition={transition}
              >
                <span className="sidebar-user-name-minimal">{displayName}</span>
                <ChevronDown size={14} style={{ opacity: 0.5 }} />
              </motion.div>
            </button>
          </div>
        </div>
      </motion.aside>

      {/* Main Content */}
      <div 
        inert={mobileOpen}
        className={mainClass}
        style={bgStyle}
      >
        {/* Mobile header */}
        <header className="mobile-header">
          <button
            ref={menuRef}
            className="mobile-menu-trigger"
            aria-controls="app-navigation"
            aria-expanded={mobileOpen}
            aria-label={t('Open navigation')}
            onClick={() => setMobileOpen(true)}
          >
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" style={{ width: 22, height: 22 }}>
              <path d="M4 6h16M4 12h16M4 18h16" />
            </svg>
          </button>
          <span className="mobile-header-logo"><img className="mobile-brand-mark" src="/assets/sumitomo-logo-v2.webp" alt="" aria-hidden="true" /><span className="mobile-brand-text" lang="ja">住友勉強</span></span>
          <button type="button" className="interface-language-toggle" aria-label={t(language === 'en' ? 'Switch to Japanese' : 'Switch to English')} onClick={() => setLanguage(language === 'en' ? 'ja' : 'en')} lang={language === 'en' ? 'ja' : 'en'}>{language === 'en' ? '日本語' : 'EN'}</button>
        </header>

        <main ref={mainRef} className={`main-scroll ${current === "drill" ? "main-scroll--practice" : current === "immersion" ? "main-scroll--immersion" : ""}`}>
          {children}
        </main>
      </div>

      {/* Mobile Bottom Tab */}
      <nav inert={mobileOpen} className="bottom-tab" aria-label={t('Main navigation')}>
        {navItems.map((item) => {
          const Icon = item.icon
          const isActive = isNavActive(item.key, current)
          return (
            <button
              key={item.key}
              className={`tab-btn ${isActive ? 'active' : ''}`}
              onClick={() => onNavigate(item.key)}
              aria-label={t(item.label)}
                  aria-current={isActive ? "page" : undefined}
            >
              <Icon size={20} strokeWidth={isActive ? 2 : 1.5} />
              <span style={{ fontSize: 10, marginTop: 2, fontWeight: isActive ? 600 : 400 }}>{t(item.key === 'add' ? 'Add' : item.label)}</span>
            </button>
          )
        })}
      </nav>
    </div>
  )
}
