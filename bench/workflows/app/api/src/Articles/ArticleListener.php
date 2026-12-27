<?php

namespace Harbour\Articles;

use Harbour\Db;
use Harbour\Mailer;

final class ArticleListener
{
    public function __construct(private Db $db, private Mailer $mailer)
    {
    }

    public function handle(array $payload): void
    {
        $article = $this->db->one('SELECT title, body FROM articles WHERE id = ?', [$payload['id']]);
        foreach ($this->db->all('SELECT email FROM members WHERE subscribed = TRUE') as $member) {
            $this->mailer->send($member['email'], $article['title'], strip_tags($article['body']));
        }
    }
}
