export type PageMeta = {
  title: string
  subtitle: string
}

export type ShellOutletContext = {
  setPageMeta: (meta: PageMeta | null) => void
}
