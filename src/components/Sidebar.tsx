
import { NavLink } from 'react-router-dom'
import {
  LayoutDashboard,
  Languages,
  BookOpen,
  PenTool,
  ChartNoAxesCombined,
  Settings
} from 'lucide-react'

const navigationGroups = [
  [
    {
      name: 'Dashboard',
      path: '/',
      icon: LayoutDashboard
    }
  ],
  [
    {
      name: 'Vocab',
      path: '/vocab',
      icon: Languages
    },
    {
      name: 'Grammar',
      path: '/grammar',
      icon: BookOpen
    },
    {
      name: 'Kanji',
      path: '/kanji',
      icon: PenTool
    }
  ],
  [
    {
      name: 'Statistics',
      path: '/statistics',
      icon: ChartNoAxesCombined
    },
    {
      name: 'Settings',
      path: '/settings',
      icon: Settings
    }
  ]
]

function Sidebar() {
  return (
    <aside className="sidebar">
      <div className="sidebar-brand">
        <h1 lang="ja">日本語</h1>
        <p>Japanese Study</p>
      </div>

      <nav className="sidebar-navigation"
           aria-label="Main navigation">
        {navigationGroups.map((group, index) => (
          <div className="nav-group" key={index}>
            {group.map((item) => (
              <NavLink
                key={item.path}
                to={item.path}
                end={item.path === '/'}
                className={({ isActive }) =>
                  `nav-link ${isActive ? 'active' : ''}`
                }
              >
                <item.icon size={19} strokeWidth={1.7} />
                <span>{item.name}</span>
              </NavLink>
            ))}
          </div>
        ))}
      </nav>

      <div className="sidebar-footer">
        <p lang="ja">毎日少しずつ。</p>
        <span>A little every day.</span>
      </div>
    </aside>
  )
}

export default Sidebar
