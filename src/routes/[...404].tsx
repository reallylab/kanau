import { paths } from "../router"

export default function NotFound() {
  return (
    <div class="flex flex-col gap-3">
      <h1 class="text-2xl font-semibold tracking-tight">Page not found</h1>
      <a class="text-neutral-400 underline hover:text-neutral-100" href={paths()}>
        Back to Today
      </a>
    </div>
  )
}
