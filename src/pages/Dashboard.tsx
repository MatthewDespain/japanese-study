
import { Languages, BookOpen, PenTool } from 'lucide-react'
import { Link } from 'react-router-dom'

const statistics = [
  { label: 'Vocabulary', value: 0, icon: Languages },
  { label: 'Grammar points', value: 0, icon: BookOpen },
  { label: 'Kanji learned', value: 0, icon: PenTool }
]

function Dashboard() {
  return (
    <div className="page">
      <header className="page-header">
        <span className="page-label">Dashboard</span>
        <h1 lang="ja">おかえりなさい！</h1>
        <p>A little progress every day.</p>
      </header>

      <div className="stats-grid">
        {statistics.map((stat) => (
          <div className="card stat-card" key={stat.label}>
            <stat.icon size={22} strokeWidth={1.7} />
            <h2>{stat.value}</h2>
            <p>{stat.label}</p>
          </div>
        ))}
      </div>

      <section className="card">
        <h2>Study activity</h2>
        <div className="empty-state">
          <p>No study activity yet.</p>
        </div>
      </section>

      <section className="card continue-card">
        <div>
          <h2>Continue studying</h2>
          <p>Build your Japanese vocabulary.</p>
        </div>

        <Link to="/vocab" className="primary-button">
          Start studying
        </Link>
      </section>
    </div>
  )
}

export default Dashboard
