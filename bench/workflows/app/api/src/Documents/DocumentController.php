<?php

namespace Harbour\Documents;

use Harbour\Db;

final class DocumentController
{
    public function __construct(private Db $db)
    {
    }

    public function share(array $request): array
    {
        $token = bin2hex(random_bytes(32));
        $this->db->run(
            'INSERT INTO share_links (token_hash, document_id, created_at) VALUES (?, ?, CURRENT_TIMESTAMP)',
            [hash('sha256', $token), $request['id']]
        );

        return ['status' => 200, 'url' => '/shared/' . $token];
    }

    public function trash(array $request): array
    {
        $this->db->run('UPDATE documents SET deleted_at = CURRENT_TIMESTAMP WHERE id = ?', [$request['id']]);

        return ['status' => 200, 'message' => 'Moved to the trash.'];
    }

    public function restore(array $request): array
    {
        $this->db->run('UPDATE documents SET deleted_at = NULL WHERE id = ?', [$request['id']]);

        return ['status' => 200, 'message' => 'Document restored.'];
    }
}
