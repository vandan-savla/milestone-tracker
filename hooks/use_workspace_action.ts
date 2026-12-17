"use client"
import { useState, useTransition } from "react"

export function useWorkspaceAction() {
  const [pending, start_transition] = useTransition()
  const [error, set_error] = useState("")
  function run(task: () => Promise<void>) {
    set_error("")
    start_transition(async () => {
      try {
        await task()
      } catch (failure) {
        set_error(
          failure instanceof Error ? failure.message : "Please try again."
        )
      }
    })
  }
  return { pending, error, run }
}
