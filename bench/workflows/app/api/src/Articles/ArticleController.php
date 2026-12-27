<?php

namespace Harbour\Articles;

use Harbour\Db;
use Harbour\Events;

final class ArticleController
{
    public function __construct(private Db $db, private Events $events)
    {
    }

    public function save(array $request): array
    {
        $this->db->run(
            'UPDATE articles SET title = ?, body = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?',
            [$request['title'], $request['body'], $request['id']]
        );

        return ['status' => 200];
    }

    public function publish(array $request): array
    {
        $first = $this->db->run(
            'UPDATE articles SET first_published_at = CURRENT_TIMESTAMP WHERE id = ? AND first_published_at IS NULL',
            [$request['id']]
        ) === 1;
        $this->db->run("UPDATE articles SET status = 'published' WHERE id = ?", [$request['id']]);
        if ($first) {
            $this->events->emit('article.live', ['id' => $request['id']]);
        }

        return ['status' => 200, 'message' => 'Article published.'];
    }

    public function unpublish(array $request): array
    {
        $this->db->run("UPDATE articles SET status = 'draft' WHERE id = ?", [$request['id']]);

        return ['status' => 200, 'message' => 'Article is a draft again.'];
    }
}
