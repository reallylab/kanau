import { paths } from "../router"

export default function NotFound() {
  return (
    <div class="flex flex-col gap-3">
      <h1 class="text-heading-32">Page not found</h1>
      <a class="text-gray-900 underline hover:text-gray-1000" href={paths()}>
        Back to Today
      </a>
    </div>
  )
}
