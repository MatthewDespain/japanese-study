interface PageHeaderProps {

  title: string

  japanese?: string

  description?: string

}

export default function PageHeader({

  title,
  japanese,
  description

}: PageHeaderProps) {

  return (

    <header className="page-header compact-page-header">

      <div className="page-title-group">

        <h1>
          {title}
        </h1>

        {japanese && (

          <span
            className="page-japanese-title"
            lang="ja"
          >
            {japanese}
          </span>

        )}

      </div>

      {description && (

        <p className="page-description">

          {description}

        </p>

      )}

    </header>

  )
}