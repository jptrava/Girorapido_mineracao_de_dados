package com.girorapido.api.admin.dto;

import java.util.List;

public record AdminPage<T>(List<T> content, int page, int size, long totalElements, int totalPages) {}
