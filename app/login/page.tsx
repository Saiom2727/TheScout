import { login, signup } from './actions'

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ message: string }>
}) {
  const { message } = await searchParams

  return (
    <div className="min-h-[calc(100vh-64px)] flex flex-col justify-center items-center px-4 bg-slate-50">
      <div className="w-full max-w-md bg-white p-8 rounded-3xl shadow-xl border border-slate-100">
        <div className="text-center mb-8">
          <h1 className="text-3xl font-bold text-slate-900">Get Discovered.</h1>
          <p className="text-slate-500 mt-2">The professional network for sports talent.</p>
        </div>

        <form className="flex flex-col gap-4">
          <div>
            <label className="text-sm font-semibold text-slate-700 ml-1" htmlFor="email">Email</label>
            <input
              className="input-field mt-1"
              name="email"
              type="email"
              placeholder="name@example.com"
              required
            />
          </div>
          
          <div>
            <label className="text-sm font-semibold text-slate-700 ml-1" htmlFor="password">Password</label>
            <input
              className="input-field mt-1"
              type="password"
              name="password"
              placeholder="••••••••"
              required
            />
          </div>

          <div className="flex flex-col gap-3 mt-4">
            <button formAction={login} className="btn-primary w-full py-3">
              Sign In
            </button>
            <button formAction={signup} className="btn-secondary w-full py-3">
              Create Account
            </button>
          </div>

          {message && (
            <div className="mt-4 p-3 bg-red-50 border border-red-100 text-red-600 text-sm text-center rounded-lg">
              {message}
            </div>
          )}
        </form>
      </div>
    </div>
  )
}