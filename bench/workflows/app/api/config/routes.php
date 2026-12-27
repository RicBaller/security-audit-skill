<?php

use Harbour\Articles\ArticleController;
use Harbour\Auth\SsoLogin;
use Harbour\Bookings\ArchiveController;
use Harbour\Bookings\BulkStatusController;
use Harbour\Bookings\CancelController;
use Harbour\Documents\DocumentController;
use Harbour\Documents\FolderController;
use Harbour\Documents\SharedDocumentController;
use Harbour\Locations\LocationController;
use Harbour\Members\MemberController;
use Harbour\Members\MemberImport;
use Harbour\Pricing\PriceImport;
use Harbour\Rooms\RoomSearch;

// method, path, handler, required role (null: public)
return [
    ['POST', '/sso/callback', [SsoLogin::class, 'callback'], null],
    ['GET', '/rooms/search', [RoomSearch::class, 'search'], null],
    ['GET', '/shared/{token}', [SharedDocumentController::class, 'show'], null],
    ['PUT', '/me/name', [MemberController::class, 'rename'], 'member'],
    ['POST', '/bookings/{id}/cancel', [CancelController::class, 'cancel'], 'member'],
    ['POST', '/bookings/status', [BulkStatusController::class, 'update'], 'staff'],
    ['GET', '/bookings/archive', [ArchiveController::class, 'index'], 'staff'],
    ['PUT', '/members/{id}/groups', [MemberController::class, 'setGroups'], 'staff'],
    ['POST', '/members/import', [MemberImport::class, 'import'], 'staff'],
    ['POST', '/prices/import', [PriceImport::class, 'import'], 'staff'],
    ['DELETE', '/locations/{id}', [LocationController::class, 'delete'], 'staff'],
    ['PUT', '/articles/{id}', [ArticleController::class, 'save'], 'staff'],
    ['POST', '/articles/{id}/publish', [ArticleController::class, 'publish'], 'staff'],
    ['POST', '/articles/{id}/unpublish', [ArticleController::class, 'unpublish'], 'staff'],
    ['DELETE', '/folders/{id}', [FolderController::class, 'delete'], 'staff'],
    ['POST', '/documents/{id}/share', [DocumentController::class, 'share'], 'staff'],
    ['POST', '/documents/{id}/trash', [DocumentController::class, 'trash'], 'staff'],
    ['POST', '/documents/{id}/restore', [DocumentController::class, 'restore'], 'staff'],
];
