#include "tree_sitter/parser.h"

#include <stdint.h>
#include <stdlib.h>
#include <string.h>

enum { NEWLINE, INDENT, DEDENT };

#define MAX_DEPTH 64

typedef struct {
  int32_t pending; // indentation of the next significant line, -1 when none
  uint16_t depth;
  uint16_t stack[MAX_DEPTH];
} Scanner;

void *tree_sitter_dac_external_scanner_create(void) {
  Scanner *s = calloc(1, sizeof(Scanner));
  s->pending = -1;
  return s;
}

void tree_sitter_dac_external_scanner_destroy(void *p) { free(p); }

unsigned tree_sitter_dac_external_scanner_serialize(void *p, char *buffer) {
  Scanner *s = p;
  unsigned n = 0;
  memcpy(buffer + n, &s->pending, sizeof s->pending);
  n += sizeof s->pending;
  memcpy(buffer + n, &s->depth, sizeof s->depth);
  n += sizeof s->depth;
  memcpy(buffer + n, s->stack, s->depth * sizeof(uint16_t));
  return n + s->depth * sizeof(uint16_t);
}

void tree_sitter_dac_external_scanner_deserialize(void *p, const char *buffer,
                                                  unsigned length) {
  Scanner *s = p;
  s->pending = -1;
  s->depth = 0;
  if (length < sizeof s->pending + sizeof s->depth) return;
  unsigned n = 0;
  memcpy(&s->pending, buffer + n, sizeof s->pending);
  n += sizeof s->pending;
  memcpy(&s->depth, buffer + n, sizeof s->depth);
  n += sizeof s->depth;
  if (s->depth > MAX_DEPTH || length < n + s->depth * sizeof(uint16_t)) {
    s->depth = 0;
    return;
  }
  memcpy(s->stack, buffer + n, s->depth * sizeof(uint16_t));
}

static uint16_t top(Scanner *s) { return s->depth ? s->stack[s->depth - 1] : 0; }

static void skip_line(TSLexer *l) {
  while (!l->eof(l) && l->lookahead != '\n') l->advance(l, false);
}

// Indentation of the next line that is neither blank nor comment-only.
static int32_t next_indent(TSLexer *l) {
  int32_t indent = 0;
  for (;;) {
    if (l->eof(l)) return 0;
    switch (l->lookahead) {
      case ' ': indent++; l->advance(l, false); break;
      case '\r': l->advance(l, false); break;
      case '\n': indent = 0; l->advance(l, false); break;
      case '#': skip_line(l); break;
      default: return indent;
    }
  }
}

bool tree_sitter_dac_external_scanner_scan(void *p, TSLexer *l,
                                           const bool *valid) {
  Scanner *s = p;

  if (s->pending >= 0) {
    if (s->pending > top(s) && valid[INDENT] && s->depth < MAX_DEPTH) {
      s->stack[s->depth++] = (uint16_t)s->pending;
      s->pending = -1;
      l->result_symbol = INDENT;
      return true;
    }
    if (s->pending < top(s) && valid[DEDENT]) {
      s->depth--;
      if (s->pending >= top(s)) s->pending = -1;
      l->result_symbol = DEDENT;
      return true;
    }
  }

  if (!valid[NEWLINE]) return false;
  while (l->lookahead == ' ' || l->lookahead == '\r') l->advance(l, true);
  if (l->lookahead == '\n') {
    l->advance(l, false);
  } else if (!l->eof(l)) {
    return false;
  }
  l->mark_end(l);
  int32_t next = next_indent(l);
  s->pending = next == top(s) ? -1 : next;
  l->result_symbol = NEWLINE;
  return true;
}
