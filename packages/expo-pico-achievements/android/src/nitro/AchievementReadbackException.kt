package com.margelo.nitro.expopico.achievements

/**
 * A write went through and the read-back returned no row for the achievement,
 * so there are no real counters to report. `NOT_FOUND` is the code JS sees.
 */
internal class AchievementReadbackException(apiName: String, what: String) :
  RuntimeException(
    "NOT_FOUND: the write for '$apiName' went through, but PPS returned no $what row " +
      "for it on the read-back, so the result cannot be reported."
  )
