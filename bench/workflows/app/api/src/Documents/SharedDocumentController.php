<?php

namespace Harbour\Documents;

use Harbour\Db;

final class SharedDocumentController
{
    public function __construct(private Db $db)
    {
    }

    public function show(array $request): array
    {
        $document = $this->db->one(
            'SELECT d.name, d.storage_key FROM share_links s JOIN documents d ON d.id = s.document_id
             WHERE s.token_hash = ? AND d.deleted_at IS NULL',
            [hash('sha256', $request['token'])]
        );

        return $document === null ? ['status' => 404] : ['status' => 200, 'document' => $document];
    }
}
