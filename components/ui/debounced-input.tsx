"use client"

import { useEffect, useRef, useState } from "react"

interface DebouncedInputProps
  extends Omit<React.InputHTMLAttributes<HTMLInputElement>, "value" | "onChange" | "defaultValue"> {
  /** Valor vindo do servidor/cache. */
  value: string
  /** Chamado com o texto final: depois de uma pausa na digitação ou ao sair do campo. */
  onCommit: (value: string) => void
  delay?: number
}

/**
 * Campo de texto que guarda o que a pessoa digita localmente e só avisa o pai quando ela
 * para de digitar (ou sai do campo). Evita uma gravação por tecla e impede que o refetch
 * periódico da lista sobrescreva o texto no meio da digitação.
 */
export function DebouncedInput({ value, onCommit, delay = 600, onFocus, onBlur, ...rest }: DebouncedInputProps) {
  const [local, setLocal] = useState(value)
  const [prevValue, setPrevValue] = useState(value)
  const [isFocused, setIsFocused] = useState(false)
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const lastCommitted = useRef(value)
  const onCommitRef = useRef(onCommit)

  useEffect(() => {
    onCommitRef.current = onCommit
  }, [onCommit])

  useEffect(() => {
    lastCommitted.current = value
  }, [value])

  // Só aceita o valor de fora quando a pessoa não está digitando (ajuste durante o render,
  // sem efeito: https://react.dev/learn/you-might-not-need-an-effect).
  if (value !== prevValue) {
    setPrevValue(value)
    if (!isFocused) setLocal(value)
  }

  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current)
    },
    []
  )

  const commit = (next: string) => {
    if (timer.current) clearTimeout(timer.current)
    timer.current = null
    if (next === lastCommitted.current) return
    lastCommitted.current = next
    onCommitRef.current(next)
  }

  return (
    <input
      {...rest}
      value={local}
      onFocus={(e) => {
        setIsFocused(true)
        onFocus?.(e)
      }}
      onChange={(e) => {
        const next = e.target.value
        setLocal(next)
        if (timer.current) clearTimeout(timer.current)
        timer.current = setTimeout(() => commit(next), delay)
      }}
      onBlur={(e) => {
        setIsFocused(false)
        commit(e.target.value)
        onBlur?.(e)
      }}
    />
  )
}
