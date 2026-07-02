'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { createClient } from '@/utils/supabase/server'

export async function login(formData: FormData) {
  console.log("Login attempt started...")
  const supabase = await createClient()

  const email = formData.get('email') as string
  const password = formData.get('password') as string

  const { data, error } = await supabase.auth.signInWithPassword({
    email,
    password,
  })

  if (error) {
    console.log("Login error:", error.message)
    return redirect('/login?message=' + encodeURIComponent(error.message))
  }

  console.log("Login successful for:", data.user?.email)
  revalidatePath('/', 'layout')
  return redirect('/')
}

export async function signup(formData: FormData) {
  console.log("Signup attempt started...")
  const supabase = await createClient()

  const email = formData.get('email') as string
  const password = formData.get('password') as string

  const { data, error } = await supabase.auth.signUp({
    email,
    password,
  })

  if (error) {
    console.log("Signup error:", error.message)
    return redirect('/login?message=' + encodeURIComponent(error.message))
  }

  console.log("Signup successful, redirecting...")
  
  // If email confirmation is OFF, we can go straight to onboarding
  return redirect('/onboarding')
}